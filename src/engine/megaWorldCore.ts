/**
 * Massive 100 km x 100 km Open-World Topology & Road-First Spatial Exclusion Core.
 * Pure TypeScript (zero Three.js imports) — single source of truth shared by
 * Chunk Streaming, Vehicle/Player Physics, Dense AI Traffic, Toll Plazas, and GPS Map.
 */

import type { CityLandmarkAction } from './cityCollisions';

import { HANDCRAFTED_SPLINE_BOUNDS, isCbdGridSuppressedAt, querySplineRoadAt } from './handcraftedRoads';
import { getCityDistrictAt } from './cityZoning';

export const WORLD_HALF_EXTENT_M = 50_000; // [-50,000m .. +50,000m] = 100 km x 100 km
export const CHUNK_SIZE_M = 400; // 400m x 400m streaming world tiles
export const MAIN_ISLAND_BASE_RADIUS_M = 15_200; // ~30.4 km diameter main island
export const COASTAL_LOOP_RADIUS_M = 13_600; // ~85.4 km continuous scenic island perimeter loop
export const OUTER_RING_MOTORWAY_RADIUS_M = 6_000; // ~37.7 km 8-lane orbital motorway ring
export const ARCHIPELAGO_RING_RADIUS_M = 42_000; // ~264 km outer archipelago ocean causeway ring

export const MEGA_WORLD_STATS = {
  worldSpanKm: (WORLD_HALF_EXTENT_M * 2) / 1000,
  motorwayLoopKm: Number(((2 * Math.PI * OUTER_RING_MOTORWAY_RADIUS_M) / 1000).toFixed(1)),
  coastalLoopKm: Number(((2 * Math.PI * COASTAL_LOOP_RADIUS_M) / 1000).toFixed(1)),
  archipelagoLoopKm: Number(((2 * Math.PI * ARCHIPELAGO_RING_RADIUS_M) / 1000).toFixed(1)),
} as const;

export const CBD_HALF_EXTENT_M = 2_400; // 4.8 km x 4.8 km Downtown CBD
export const CBD_BLOCK_SPACING_M = 200; // Spacious 200m city blocks (no cramped micro-grid)
export const SUBURB_HALF_EXTENT_M = 5_760; // ~11.5 km suburban townships surrounding CBD
export const SUBURB_BLOCK_SPACING_M = 240; // Wide 240m suburban blocks

export const VICTORY_ROUNDABOUT_SPEC = {
  cx: 0,
  cz: 0,
  islandRadius: 24,
  outerRadius: 44,
} as const;

export const TOLLWAY_EW = {
  z: -800,
  minX: -12_000,
  maxX: 12_000,
  elevatedMinX: -4_200,
  elevatedMaxX: 4_200,
  rampLen: 195,
  deckY: 10.8,
  halfWidth: 11.5, // 23m total 6-lane tollway deck
} as const;

export const TOLLWAY_NS = {
  x: -800,
  minZ: -12_000,
  maxZ: 12_000,
  elevatedMinZ: -4_200,
  elevatedMaxZ: 4_200,
  rampLen: 195,
  deckY: 10.8,
  halfWidth: 11.5,
} as const;

export interface TollwayInterchangeLoopDef {
  id: string;
  nameTh: string;
  cx: number;
  cz: number;
  radius: number;
  halfWidth: number;
  startAngle: number;
  endAngle: number;
  deckY: number;
}

/** 4 sweeping elevated curved slip-loops connecting EW & NS tollways at (-800, -800) like a real multi-level expressway exchange. */
export const TOLLWAY_INTERCHANGE_LOOPS: readonly TollwayInterchangeLoopDef[] = [
  { id: 'ic_loop_se', nameTh: 'ทางวนเชื่อมทางด่วนตะวันออก-ใต้', cx: TOLLWAY_NS.x + 86, cz: TOLLWAY_EW.z + 86, radius: 86, halfWidth: 5.5, startAngle: Math.PI, endAngle: Math.PI * 1.5, deckY: TOLLWAY_EW.deckY },
  { id: 'ic_loop_ne', nameTh: 'ทางวนเชื่อมทางด่วนตะวันออก-เหนือ', cx: TOLLWAY_NS.x + 86, cz: TOLLWAY_EW.z - 86, radius: 86, halfWidth: 5.5, startAngle: Math.PI * 0.5, endAngle: Math.PI, deckY: TOLLWAY_EW.deckY },
  { id: 'ic_loop_sw', nameTh: 'ทางวนเชื่อมทางด่วนตะวันตก-ใต้', cx: TOLLWAY_NS.x - 86, cz: TOLLWAY_EW.z + 86, radius: 86, halfWidth: 5.5, startAngle: Math.PI * 1.5, endAngle: Math.PI * 2, deckY: TOLLWAY_EW.deckY },
  { id: 'ic_loop_nw', nameTh: 'ทางวนเชื่อมทางด่วนตะวันตก-เหนือ', cx: TOLLWAY_NS.x - 86, cz: TOLLWAY_EW.z - 86, radius: 86, halfWidth: 5.5, startAngle: 0, endAngle: Math.PI * 0.5, deckY: TOLLWAY_EW.deckY },
] as const;

export interface TollwaySideRampDef {
  id: string;
  nameTh: string;
  axis: 'ew' | 'ns';
  /** Main tollway centerline coordinate (TOLLWAY_EW.z or TOLLWAY_NS.x). */
  tollFixedCoord: number;
  /** Which side of main tollway deck (+1 or -1). Ramp center = tollFixedCoord + side * 15.6. */
  side: 1 | -1;
  /** Along-axis coordinate where ramp meets ground street level (y = 0). */
  groundCoord: number;
  /** Along-axis coordinate where ramp finishes climbing to deckY (7.2m) and opens merge apron. */
  topCoord: number;
  /** Length (m) of flat merge deck at y = 7.2m extending beyond topCoord (away from groundCoord). */
  mergeLen: number;
  halfWidth: number;
  deckY: number;
}

/** 10 Express Slip On-Ramps / Off-Ramps connecting CBD & suburban avenues directly onto both elevated tollways! */
export const TOLLWAY_SIDE_RAMPS: readonly TollwaySideRampDef[] = [
  // East-West Elevated Tollway (z = -800)
  {
    id: 'ramp_ew_siam_up',
    nameTh: 'ทางขึ้นทางด่วนพหลโยธิน–อนุสาวรีย์ฯ (มุ่งตะวันออก)',
    axis: 'ew',
    tollFixedCoord: TOLLWAY_EW.z,
    side: 1,
    groundCoord: 20,
    topCoord: 150,
    mergeLen: 60,
    halfWidth: 4.8,
    deckY: TOLLWAY_EW.deckY,
  },
  {
    id: 'ramp_ew_siam_west',
    nameTh: 'ทางขึ้นทางด่วนอารีย์–พหลโยธิน (มุ่งตะวันตก)',
    axis: 'ew',
    tollFixedCoord: TOLLWAY_EW.z,
    side: -1,
    groundCoord: 380,
    topCoord: 250,
    mergeLen: 60,
    halfWidth: 4.8,
    deckY: TOLLWAY_EW.deckY,
  },
  {
    id: 'ramp_ew_asoke_east',
    nameTh: 'ทางขึ้นทางด่วนอโศก–พระราม 9 (CBD ตะวันออก)',
    axis: 'ew',
    tollFixedCoord: TOLLWAY_EW.z,
    side: 1,
    groundCoord: 1_220,
    topCoord: 1_350,
    mergeLen: 60,
    halfWidth: 4.8,
    deckY: TOLLWAY_EW.deckY,
  },
  {
    id: 'ramp_ew_bangna_suburb',
    nameTh: 'ทางขึ้นทางด่วนศรีนครินทร์–บางนา (ชานเมืองตะวันออก)',
    axis: 'ew',
    tollFixedCoord: TOLLWAY_EW.z,
    side: -1,
    groundCoord: 2_860,
    topCoord: 2_730,
    mergeLen: 60,
    halfWidth: 4.8,
    deckY: TOLLWAY_EW.deckY,
  },
  {
    id: 'ramp_ew_thonburi_cbd',
    nameTh: 'ทางขึ้นทางด่วนปิ่นเกล้า–ฝั่งธนบุรี (CBD ตะวันตก)',
    axis: 'ew',
    tollFixedCoord: TOLLWAY_EW.z,
    side: 1,
    groundCoord: -1_620,
    topCoord: -1_490,
    mergeLen: 60,
    halfWidth: 4.8,
    deckY: TOLLWAY_EW.deckY,
  },
  {
    id: 'ramp_ew_ratchaphruek',
    nameTh: 'ทางขึ้นทางด่วนราชพฤกษ์–ตลิ่งชัน (ชานเมืองตะวันตก)',
    axis: 'ew',
    tollFixedCoord: TOLLWAY_EW.z,
    side: -1,
    groundCoord: -2_860,
    topCoord: -2_730,
    mergeLen: 60,
    halfWidth: 4.8,
    deckY: TOLLWAY_EW.deckY,
  },
  // North-South Elevated Tollway (x = -800)
  {
    id: 'ramp_ns_rama8_south',
    nameTh: 'ทางขึ้นทางด่วนพระราม 8–ราชดำเนิน (มุ่งใต้)',
    axis: 'ns',
    tollFixedCoord: TOLLWAY_NS.x,
    side: 1,
    groundCoord: 220,
    topCoord: 350,
    mergeLen: 60,
    halfWidth: 4.8,
    deckY: TOLLWAY_NS.deckY,
  },
  {
    id: 'ramp_ns_sathorn_south',
    nameTh: 'ทางขึ้นทางด่วนสาทร–สีลม (CBD ใต้)',
    axis: 'ns',
    tollFixedCoord: TOLLWAY_NS.x,
    side: 1,
    groundCoord: 1_580,
    topCoord: 1_450,
    mergeLen: 60,
    halfWidth: 4.8,
    deckY: TOLLWAY_NS.deckY,
  },
  {
    id: 'ramp_ns_bangsue_north',
    nameTh: 'ทางขึ้นทางด่วนบางซื่อ–จตุจักร (CBD เหนือ)',
    axis: 'ns',
    tollFixedCoord: TOLLWAY_NS.x,
    side: -1,
    groundCoord: -1_620,
    topCoord: -1_490,
    mergeLen: 60,
    halfWidth: 4.8,
    deckY: TOLLWAY_NS.deckY,
  },
  {
    id: 'ramp_ns_donmueang_north',
    nameTh: 'ทางขึ้นทางด่วนดอนเมือง–รังสิต (ชานเมืองเหนือ)',
    axis: 'ns',
    tollFixedCoord: TOLLWAY_NS.x,
    side: 1,
    groundCoord: -2_860,
    topCoord: -2_730,
    mergeLen: 60,
    halfWidth: 4.8,
    deckY: TOLLWAY_NS.deckY,
  },
] as const;

export const TOLLWAY_SIDE_RAMP_CENTER_OFFSET_M = 15.6;

/** Sample a single expressway side slip ramp at (x, z). Returns deck elevation & merge state when within bounds. */
export function sampleTollwaySideRamp(
  ramp: TollwaySideRampDef,
  x: number,
  z: number
): { y: number; inMergeZone: boolean; latDist: number; rampCenterFixed: number; t: number } | null {
  const along = ramp.axis === 'ew' ? x : z;
  const cross = ramp.axis === 'ew' ? z : x;
  const dir = ramp.topCoord >= ramp.groundCoord ? 1 : -1;
  const rampLen = Math.abs(ramp.topCoord - ramp.groundCoord);
  const progressM = (along - ramp.groundCoord) * dir;
  // Include 16m ground lead-in apron so connecting from cross-avenues is seamless
  if (progressM < -16 || progressM > rampLen + ramp.mergeLen) return null;

  const rampCenterFixed = ramp.tollFixedCoord + ramp.side * TOLLWAY_SIDE_RAMP_CENTER_OFFSET_M;
  const inMergeZone = progressM >= rampLen - 4;
  // In the merge zone, deck seamlessly bridges laterally from the main tollway edge out to the ramp outer edge
  const innerEdge = ramp.tollFixedCoord + ramp.side * (TOLLWAY_EW.halfWidth - 1.5);
  const outerEdge = rampCenterFixed + ramp.side * ramp.halfWidth;
  const minCross = Math.min(inMergeZone ? innerEdge : rampCenterFixed - ramp.halfWidth, outerEdge);
  const maxCross = Math.max(inMergeZone ? innerEdge : rampCenterFixed + ramp.halfWidth, outerEdge);
  const latDist = cross < minCross ? minCross - cross : cross > maxCross ? cross - maxCross : -Math.min(cross - minCross, maxCross - cross);

  const t = progressM <= 0 ? 0 : progressM >= rampLen ? 1 : progressM / rampLen;
  const y = computeSmoothRampY(t, ramp.deckY);
  return { y, inMergeZone, latDist, rampCenterFixed, t };
}

export const BTS_SKYTRAIN_CORRIDOR = {
  x: 600,
  minZ: -2_400,
  maxZ: 2_400,
  deckY: 19.6, // 8.8m clear headroom above 10.8m elevated tollways!
} as const;

export type MegaBiome =
  | 'cbd'
  | 'suburb'
  | 'motorway_belt'
  | 'highland'
  | 'coast'
  | 'beach'
  | 'river'
  | 'ocean'
  | 'outer_island';

export type MegaRoadKind =
  | 'none'
  | 'roundabout'
  | 'cbd_avenue'
  | 'suburb_street'
  | 'laterite_track'
  | 'motorway'
  | 'tollway'
  | 'coastal_highway'
  | 'causeway';

export type MegaSurfaceType = 'asphalt' | 'concrete' | 'laterite' | 'grass' | 'sand' | 'water';

export interface LateriteTrackDef {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  halfWidth: number;
}

/** Compacted red-ochre rural & mountain laterite dirt/gravel tracks (ถนนลูกรัง) connecting countryside farms & highland trails. */
export const LATERITE_TRACK_SEGMENTS: readonly LateriteTrackDef[] = [
  { id: 'lat_highland_west_ns', x1: -9_600, z1: -2_200, x2: -9_600, z2: 2_400, halfWidth: 5.5 },
  { id: 'lat_highland_south_ew', x1: -10_400, z1: 1_560, x2: -7_100, z2: 1_560, halfWidth: 5.5 },
  { id: 'lat_highland_north_ew', x1: -10_200, z1: -1_800, x2: -7_100, z2: -1_800, halfWidth: 5.2 },
  { id: 'lat_east_rural_ns', x1: 3_480, z1: 1_200, x2: 3_480, z2: 4_200, halfWidth: 5.4 },
  { id: 'lat_east_rural_ew', x1: 2_560, z1: 2_520, x2: 5_200, z2: 2_520, halfWidth: 5.4 },
  { id: 'lat_north_farm_ew', x1: 1_560, z1: -3_720, x2: 4_680, z2: -3_720, halfWidth: 5.2 },
  { id: 'lat_thonburi_orchard_ns', x1: -3_480, z1: 1_560, x2: -3_480, z2: 4_320, halfWidth: 5.2 },
] as const;

export interface ArchipelagoIslandDef {
  id: 'siam_cbd' | 'thonburi_west' | 'marina_casino' | 'highland_mountain' | 'airport_circuit';
  nameTh: string;
  subtitleTh: string;
  cx: number;
  cz: number;
  warpX: number;
  warpZ: number;
  warpYaw: number;
  accentHex: string;
  theme: 'cbd' | 'heritage' | 'marina' | 'mountain' | 'airport';
}

export interface SuspensionBridgeDef {
  id: string;
  nameTh: string;
  axis: 'ew' | 'ns';
  /** Fixed coordinate perpendicular to bridge span (z for 'ew', x for 'ns'). */
  fixedCoord: number;
  /** Span start and end along the travel axis (where bridge deck is elevated over water). */
  spanStart: number;
  spanEnd: number;
  rampLen: number;
  deckY: number;
  halfWidth: number;
  pylonHeight: number;
  style: 'rama8_gold' | 'modern_white' | 'marina_arch';
}

/** 5 Distinct Handcrafted Islands of the Bangkok Grand Archipelago (separated by Chao Phraya River & sea straits). */
export const ARCHIPELAGO_ISLANDS_5: readonly ArchipelagoIslandDef[] = [
  {
    id: 'siam_cbd',
    nameTh: 'เกาะ 1: สยาม–สาทร (CBD ใจกลางเมือง)',
    subtitleTh: 'อนุสาวรีย์ชัยฯ ตึกระฟ้า BTS ตลาดหุ้น โชว์รูมรถหรู',
    cx: 480,
    cz: -120,
    warpX: -4.2,
    warpZ: 115,
    warpYaw: Math.PI,
    accentHex: '#38bdf8',
    theme: 'cbd',
  },
  {
    id: 'thonburi_west',
    nameTh: 'เกาะ 2: ฝั่งธนบุรี & ย่านนีออนริมน้ำ',
    subtitleTh: 'ข้ามสะพานพระราม 8 ตึกแถวอิฐแดง อู่แต่งรถ & ตลาดกลางคืน',
    cx: -1_800,
    cz: -120,
    warpX: -1_000,
    warpZ: 4.5,
    warpYaw: Math.PI / 2,
    accentHex: '#f59e0b',
    theme: 'heritage',
  },
  {
    id: 'marina_casino',
    nameTh: 'เกาะ 3: เกาะมารีน่า & แกรนด์คาสิโน (Leonida Key)',
    subtitleTh: 'หาดทรายขาว คาสิโนริมอ่าว พูลวิลล่า & ท่าเรือยอชต์',
    cx: 1_900,
    cz: 1_200,
    warpX: 1_804.2,
    warpZ: 1_040,
    warpYaw: Math.PI,
    accentHex: '#ec4899',
    theme: 'marina',
  },
  {
    id: 'highland_mountain',
    nameTh: 'เกาะ 4: เกาะขุนเขาดอยสุเทพ (Touge Mountain)',
    subtitleTh: 'ข้ามช่องแคบตะวันตก ถนนขึ้นเขาโค้งซิ่ง & คฤหาสน์พาโนรามา',
    cx: -8_600,
    cz: -200,
    warpX: -8_200,
    warpZ: -4.2,
    warpYaw: -Math.PI / 2,
    accentHex: '#10b981',
    theme: 'mountain',
  },
  {
    id: 'airport_circuit',
    nameTh: 'เกาะ 5: เกาะสนามบินสุวรรณภูมิ & สนามแข่งความเร็ว',
    subtitleTh: 'ข้ามสะพานแขวนเหนือ รันเวย์สนามบิน & สนาม Grand Circuit',
    cx: -640,
    cz: -9_600,
    warpX: -795.8,
    warpZ: -9_200,
    warpYaw: Math.PI,
    accentHex: '#a855f7',
    theme: 'airport',
  },
] as const;

/** Iconic Cable-Stayed Suspension Bridges & Ocean Causeways connecting all 5 islands across water. */
export const SUSPENSION_BRIDGES: readonly SuspensionBridgeDef[] = [
  {
    id: 'bridge_rama8_main',
    nameTh: 'สะพานแขวนพระราม 8 (เชื่อมสยาม–ธนบุรี)',
    axis: 'ew',
    fixedCoord: 0,
    spanStart: -660,
    spanEnd: -370,
    rampLen: 105,
    deckY: 8.6,
    halfWidth: 12.2,
    pylonHeight: 54,
    style: 'rama8_gold',
  },
  {
    id: 'bridge_asoke_toll_river',
    nameTh: 'สะพานแขวนโทลล์เวย์อโศก–ธนบุรี',
    axis: 'ew',
    fixedCoord: TOLLWAY_EW.z,
    spanStart: -700,
    spanEnd: -410,
    rampLen: 0,
    deckY: TOLLWAY_EW.deckY,
    halfWidth: TOLLWAY_EW.halfWidth,
    pylonHeight: 48,
    style: 'rama8_gold',
  },
  {
    id: 'bridge_sathorn_south',
    nameTh: 'สะพานแขวนสาทร–เจริญนคร',
    axis: 'ew',
    fixedCoord: 800,
    spanStart: -660,
    spanEnd: -310,
    rampLen: 95,
    deckY: 7.8,
    halfWidth: 10.5,
    pylonHeight: 42,
    style: 'modern_white',
  },
  {
    id: 'bridge_cbd_edge_n2400',
    nameTh: 'สะพานนนทบุรี–พระราม 5 (ขอบเหนือ CBD)',
    axis: 'ew',
    fixedCoord: -2_400,
    spanStart: -745,
    spanEnd: -460,
    rampLen: 80,
    deckY: 7.4,
    halfWidth: 10.5,
    pylonHeight: 36,
    style: 'modern_white',
  },
  {
    id: 'bridge_cbd_north_2000',
    nameTh: 'สะพานพระราม 6–วงศ์สว่าง',
    axis: 'ew',
    fixedCoord: -2_000,
    spanStart: -740,
    spanEnd: -465,
    rampLen: 80,
    deckY: 7.4,
    halfWidth: 10.5,
    pylonHeight: 38,
    style: 'modern_white',
  },
  {
    id: 'bridge_cbd_north_1600',
    nameTh: 'สะพานพระราม 7–บางซื่อ (เชื่อมฝั่งธนฯ เหนือ)',
    axis: 'ew',
    fixedCoord: -1_600,
    spanStart: -720,
    spanEnd: -445,
    rampLen: 80,
    deckY: 7.6,
    halfWidth: 10.5,
    pylonHeight: 40,
    style: 'modern_white',
  },
  {
    id: 'bridge_cbd_north_1200',
    nameTh: 'สะพานกรุงธน (ซังฮี้)',
    axis: 'ew',
    fixedCoord: -1_200,
    spanStart: -715,
    spanEnd: -445,
    rampLen: 80,
    deckY: 7.6,
    halfWidth: 10.5,
    pylonHeight: 40,
    style: 'rama8_gold',
  },
  {
    id: 'bridge_cbd_mid_n400',
    nameTh: 'สะพานสมเด็จพระปิ่นเกล้า (CBD กลาง-เหนือ)',
    axis: 'ew',
    fixedCoord: -400,
    spanStart: -690,
    spanEnd: -375,
    rampLen: 85,
    deckY: 7.4,
    halfWidth: 10.5,
    pylonHeight: 38,
    style: 'rama8_gold',
  },
  {
    id: 'bridge_cbd_mid_s400',
    nameTh: 'สะพานพุทธยอดฟ้า (CBD กลาง-ใต้)',
    axis: 'ew',
    fixedCoord: 400,
    spanStart: -660,
    spanEnd: -340,
    rampLen: 90,
    deckY: 7.4,
    halfWidth: 10.5,
    pylonHeight: 38,
    style: 'modern_white',
  },
  {
    id: 'bridge_cbd_south_1200',
    nameTh: 'สะพานกรุงเทพ–เจริญกรุง',
    axis: 'ew',
    fixedCoord: 1_200,
    spanStart: -600,
    spanEnd: -275,
    rampLen: 80,
    deckY: 7.6,
    halfWidth: 10.5,
    pylonHeight: 40,
    style: 'modern_white',
  },
  {
    id: 'bridge_cbd_south_1600',
    nameTh: 'สะพานภูมิพล–พระราม 3 (เชื่อมฝั่งธนฯ ใต้)',
    axis: 'ew',
    fixedCoord: 1_600,
    spanStart: -640,
    spanEnd: -270,
    rampLen: 80,
    deckY: 7.8,
    halfWidth: 10.5,
    pylonHeight: 42,
    style: 'rama8_gold',
  },
  {
    id: 'bridge_cbd_south_2000',
    nameTh: 'สะพานพระราม 9–สุขสวัสดิ์',
    axis: 'ew',
    fixedCoord: 2_000,
    spanStart: -580,
    spanEnd: -265,
    rampLen: 80,
    deckY: 7.6,
    halfWidth: 10.5,
    pylonHeight: 38,
    style: 'rama8_gold',
  },
  {
    id: 'bridge_cbd_edge_s2400',
    nameTh: 'สะพานกาญจนาภิเษก–พระประแดง (ขอบใต้ CBD)',
    axis: 'ew',
    fixedCoord: 2_400,
    spanStart: -580,
    spanEnd: -275,
    rampLen: 80,
    deckY: 7.4,
    halfWidth: 10.5,
    pylonHeight: 36,
    style: 'modern_white',
  },
  {
    id: 'bridge_marina_west',
    nameTh: 'สะพานเชื่อมเกาะมารีน่า & คาสิโน (ฝั่งตะวันตก)',
    axis: 'ew',
    fixedCoord: 1_200,
    spanStart: 1_150,
    spanEnd: 1_475,
    rampLen: 75,
    deckY: 6.4,
    halfWidth: 10.4,
    pylonHeight: 34,
    style: 'marina_arch',
  },
  {
    id: 'bridge_marina_east',
    nameTh: 'สะพานเชื่อมเกาะมารีน่า (ฝั่งตะวันออก)',
    axis: 'ew',
    fixedCoord: 1_200,
    spanStart: 2_430,
    spanEnd: 2_755,
    rampLen: 75,
    deckY: 6.4,
    halfWidth: 10.4,
    pylonHeight: 34,
    style: 'marina_arch',
  },
  {
    id: 'bridge_marina_north',
    nameTh: 'สะพานเชื่อมเกาะมารีน่า (ฝั่งเหนือ)',
    axis: 'ns',
    fixedCoord: 1_800,
    spanStart: 400,
    spanEnd: 700,
    rampLen: 75,
    deckY: 6.4,
    halfWidth: 10.4,
    pylonHeight: 34,
    style: 'marina_arch',
  },
  {
    id: 'bridge_marina_south',
    nameTh: 'สะพานเชื่อมเกาะมารีน่า (ฝั่งใต้)',
    axis: 'ns',
    fixedCoord: 1_800,
    spanStart: 1_655,
    spanEnd: 1_965,
    rampLen: 75,
    deckY: 6.4,
    halfWidth: 10.4,
    pylonHeight: 34,
    style: 'marina_arch',
  },
  {
    id: 'bridge_highland_main',
    nameTh: 'สะพานแขวนช่องแคบขุนเขาตะวันตก',
    axis: 'ew',
    fixedCoord: 0,
    spanStart: -6_825,
    spanEnd: -6_315,
    rampLen: 120,
    deckY: 9.2,
    halfWidth: 12.2,
    pylonHeight: 56,
    style: 'rama8_gold',
  },
  {
    id: 'bridge_highland_toll',
    nameTh: 'สะพานโทลล์เวย์ขุนเขาตะวันตก',
    axis: 'ew',
    fixedCoord: TOLLWAY_EW.z,
    spanStart: -6_865,
    spanEnd: -6_355,
    rampLen: 110,
    deckY: 8.6,
    halfWidth: TOLLWAY_EW.halfWidth,
    pylonHeight: 50,
    style: 'modern_white',
  },
  {
    id: 'bridge_airport_north',
    nameTh: 'สะพานแขวนสุวรรณภูมิ (เชื่อมเกาะสนามบินเหนือ)',
    axis: 'ns',
    fixedCoord: 0,
    spanStart: -7_160,
    spanEnd: -6_560,
    rampLen: 120,
    deckY: 9.2,
    halfWidth: 12.2,
    pylonHeight: 56,
    style: 'modern_white',
  },
  {
    id: 'bridge_airport_toll',
    nameTh: 'สะพานโทลล์เวย์สุวรรณภูมิ',
    axis: 'ns',
    fixedCoord: TOLLWAY_NS.x,
    spanStart: -7_160,
    spanEnd: -6_560,
    rampLen: 110,
    deckY: 8.6,
    halfWidth: TOLLWAY_NS.halfWidth,
    pylonHeight: 50,
    style: 'modern_white',
  },
  {
    id: 'bridge_harbor_south',
    nameTh: 'สะพานแขวนท่าเรือ & สนามแข่งใต้',
    axis: 'ns',
    fixedCoord: 0,
    spanStart: 6_560,
    spanEnd: 7_160,
    rampLen: 120,
    deckY: 9.2,
    halfWidth: 12.2,
    pylonHeight: 54,
    style: 'rama8_gold',
  },
  {
    id: 'bridge_harbor_toll',
    nameTh: 'สะพานโทลล์เวย์ท่าเรือใต้',
    axis: 'ns',
    fixedCoord: TOLLWAY_NS.x,
    spanStart: 6_560,
    spanEnd: 7_160,
    rampLen: 110,
    deckY: 8.6,
    halfWidth: TOLLWAY_NS.halfWidth,
    pylonHeight: 48,
    style: 'modern_white',
  },
] as const;

/** Winding Chao Phraya River centerline X coordinate for any Z within the main archipelago. */
export function getChaoPhrayaRiverCenterX(z: number): number {
  return -530 + 92 * Math.sin(z * 0.00075) + 22 * Math.cos(z * 0.00034);
}

/** Winding Chao Phraya River half-width in meters (~164m..192m total river width). */
export function getChaoPhrayaRiverHalfWidth(z: number): number {
  return 82 + 12 * Math.sin(z * 0.0012);
}

/** Signed distance to water channels carving the 5-Island Archipelago (< 0 = inside water channel). */
export function queryArchipelagoWaterChannel(x: number, z: number): {
  inWater: boolean;
  waterKind: 'none' | 'river' | 'strait';
  /** Distance into water (> 0 inside water, <= 0 on dry land). */
  depthFactor: number;
} {
  // 1. Winding Chao Phraya River slicing North-South between Island 1 (CBD) and Island 2 (Thonburi)
  if (Math.abs(z) <= 6_900) {
    const rCx = getChaoPhrayaRiverCenterX(z);
    const rHw = getChaoPhrayaRiverHalfWidth(z);
    const distFromCenter = Math.abs(x - rCx);
    if (distFromCenter < rHw) {
      const depth = Math.min(1, (rHw - distFromCenter) / 22);
      return { inWater: true, waterKind: 'river', depthFactor: depth };
    }
  }

  // 2. Marina Lagoon Strait surrounding Island 3 (organic multi-octave shoreline — never a rigid circle!)
  const dm = Math.hypot(x - 1_900, z - 1_200);
  const marinaAngle = Math.atan2(z - 1_200, x - 1_900);
  const marinaInnerR =
    535 +
    42 * Math.sin(marinaAngle * 3 + 0.5) +
    26 * Math.cos(marinaAngle * 5 - 0.8) +
    14 * Math.sin(marinaAngle * 7 + 1.3);
  const straitWidth = 178 + 24 * Math.cos(marinaAngle * 4 - 0.4) + 12 * Math.sin(marinaAngle * 6 + 0.9);
  const marinaOuterR = marinaInnerR + straitWidth;
  if (dm > marinaInnerR && dm < marinaOuterR) {
    const edgeDist = Math.min(dm - marinaInnerR, marinaOuterR - dm);
    return { inWater: true, waterKind: 'strait', depthFactor: Math.min(1, edgeDist / 26) };
  }

  // 3. Western Emerald Bay Strait separating Island 2 (Thonburi) from Island 4 (Doi Suthep Mountain)
  if (Math.abs(z) < 5_850) {
    const westWave = 68 * Math.sin(z * 0.00085);
    const westCenter = -6_570 + westWave;
    const westHw = 195;
    const dw = Math.abs(x - westCenter);
    if (dw < westHw) {
      return { inWater: true, waterKind: 'strait', depthFactor: Math.min(1, (westHw - dw) / 28) };
    }
  }

  // 4. Northern Airport Strait & Southern Harbor Bay Strait separating Island 5 & Southern Circuit Island
  if (Math.abs(x) < 5_400) {
    const northWave = 64 * Math.cos(x * 0.00085);
    const northCenter = -6_900 + northWave;
    const dn = Math.abs(z - northCenter);
    if (dn < 200) {
      return { inWater: true, waterKind: 'strait', depthFactor: Math.min(1, (200 - dn) / 28) };
    }
    const southCenter = 6_900 - northWave;
    const ds = Math.abs(z - southCenter);
    if (ds < 200) {
      return { inWater: true, waterKind: 'strait', depthFactor: Math.min(1, (200 - ds) / 28) };
    }
  }

  return { inWater: false, waterKind: 'none', depthFactor: 0 };
}

/** Identify which of the 5 major islands a dry-land coordinate belongs to (for distinct architecture). */
export function getIslandIdAt(x: number, z: number): ArchipelagoIslandDef['id'] {
  if (Math.hypot(x - 1_900, z - 1_200) <= 590) return 'marina_casino';
  if (x < -6_500) return 'highland_mountain';
  if (Math.abs(z) > 6_850) return 'airport_circuit';
  if (x < getChaoPhrayaRiverCenterX(z)) return 'thonburi_west';
  return 'siam_cbd';
}

export interface TollPlazaDef {
  id: string;
  nameTh: string;
  x: number;
  z: number;
  axis: 'ew' | 'ns';
  elevated: boolean;
  feeThb: number;
  halfWidth: number;
}

export interface MotorwayRestStopDef {
  id: string;
  nameTh: string;
  x: number;
  z: number;
  radius: number;
}

export interface MegaLandmarkDef {
  id: string;
  nameTh: string;
  subtitleTh: string;
  districtTh: string;
  x: number;
  z: number;
  action:
    | 'car_dealership'
    | 'garage'
    | 'gas_station'
    | 'food'
    | 'restaurant'
    | 'cafe'
    | 'real_estate'
    | 'bank'
    | 'stock_exchange'
    | 'home_plot'
    | 'job_center'
    | 'hospital'
    | 'market_plaza'
    | 'airport'
    | 'racetrack'
    | 'casino';
  accentHex: string;
  radius: number;
}

export interface HomeNeighborhoodPlot {
  propertyId: string;
  nameTh: string;
  districtTh: string;
  tier: 'condo' | 'suburban_house' | 'pool_villa' | 'hillside_mansion';
  x: number;
  z: number;
  facingYaw: number;
  plotHalfW: number;
  plotHalfD: number;
}

/** 8 Real Toll Plazas on Elevated Tollways & Outer Ring Approaches (animated barrier gates + Easy Pass). */
export const TOLL_PLAZAS: readonly TollPlazaDef[] = [
  { id: 'toll_ew_east_cbd', nameTh: 'ด่านโทลล์เวย์ อโศก–ตะวันออก', x: 2_600, z: TOLLWAY_EW.z, axis: 'ew', elevated: true, feeThb: 50, halfWidth: 14 },
  { id: 'toll_ew_west_cbd', nameTh: 'ด่านโทลล์เวย์ ดาวคะนอง–ตะวันตก', x: -2_600, z: TOLLWAY_EW.z, axis: 'ew', elevated: true, feeThb: 50, halfWidth: 14 },
  { id: 'toll_ew_outer_e', nameTh: 'ด่านมอเตอร์เวย์ ชลบุรี–ชายทะเล', x: 7_400, z: TOLLWAY_EW.z, axis: 'ew', elevated: false, feeThb: 60, halfWidth: 15 },
  { id: 'toll_ew_outer_w', nameTh: 'ด่านมอเตอร์เวย์ ขุนเขาตะวันตก', x: -7_400, z: TOLLWAY_EW.z, axis: 'ew', elevated: false, feeThb: 60, halfWidth: 15 },
  { id: 'toll_ns_north_cbd', nameTh: 'ด่านดอนเมืองโทลล์เวย์ (เหนือ)', x: TOLLWAY_NS.x, z: -2_600, axis: 'ns', elevated: true, feeThb: 50, halfWidth: 14 },
  { id: 'toll_ns_south_cbd', nameTh: 'ด่านบางนา–ท่าเรือ (ใต้)', x: TOLLWAY_NS.x, z: 2_600, axis: 'ns', elevated: true, feeThb: 50, halfWidth: 14 },
  { id: 'toll_ns_airport', nameTh: 'ด่านสนามบินสุวรรณภูมิ–เหนือ', x: TOLLWAY_NS.x, z: -7_400, axis: 'ns', elevated: false, feeThb: 60, halfWidth: 15 },
  { id: 'toll_ns_harbor', nameTh: 'ด่านวงแหวนอุตสาหกรรม–ใต้', x: TOLLWAY_NS.x, z: 7_400, axis: 'ns', elevated: false, feeThb: 60, halfWidth: 15 },
] as const;

/** 4 Highway Rest Stops & Fuel Plazas along the Outer Ring Motorway. */
export const MOTORWAY_REST_STOPS: readonly MotorwayRestStopDef[] = [
  { id: 'rest_ne', nameTh: 'จุดพักรถมอเตอร์เวย์ ตะวันออกเฉียงเหนือ', x: 4_340, z: -4_340, radius: 55 },
  { id: 'rest_nw', nameTh: 'จุดพักรถมอเตอร์เวย์ ตะวันตกเฉียงเหนือ', x: -4_340, z: -4_340, radius: 55 },
  { id: 'rest_se', nameTh: 'จุดพักรถมอเตอร์เวย์ ชายทะเลตะวันออกเฉียงใต้', x: 4_340, z: 4_340, radius: 55 },
  { id: 'rest_sw', nameTh: 'จุดพักรถมอเตอร์เวย์ สนามแข่งตะวันตกเฉียงใต้', x: -4_340, z: 4_340, radius: 55 },
] as const;

/** Realistically distributed multi-branch city venues across all 5 islands & highway corridors (strictly off road asphalt & dry land). */
export const MEGA_LANDMARKS: readonly MegaLandmarkDef[] = [
  // ===== 1. Core CBD Flagship Services =====
  {
    id: 'cbd_showroom',
    nameTh: 'โชว์รูมรถหรู & Supercars CBD',
    subtitleTh: 'ซื้อรถ ทดลองขับ ส่งรถถึงหน้าบ้าน',
    districtTh: 'สาทร–สีลม CBD',
    x: 24,
    z: 96,
    action: 'car_dealership',
    accentHex: '#f59e0b',
    radius: 24,
  },
  {
    id: 'cbd_garage',
    nameTh: 'อู่แต่งรถ & Dyno Pro Center (สาขาหลัก)',
    subtitleTh: 'ซ่อมรถ จูนเครื่อง ขึ้นไดโน่ เปลี่ยนสี',
    districtTh: 'ปทุมวัน–พระราม 4',
    x: -24,
    z: 96,
    action: 'garage',
    accentHex: '#38bdf8',
    radius: 24,
  },
  {
    id: 'cbd_bank_hq',
    nameTh: 'ธนาคารกลางมหานคร (HQ)',
    subtitleTh: 'ฝาก-ถอน สินเชื่อบ้าน บัญชี Easy Pass',
    districtTh: 'สาทร–สีลม CBD',
    x: 24,
    z: -96,
    action: 'bank',
    accentHex: '#10b981',
    radius: 24,
  },
  {
    id: 'cbd_stock_exchange',
    nameTh: 'ตลาดหลักทรัพย์ & ศูนย์การเงิน',
    subtitleTh: 'เทรดหุ้นไทย-ต่างประเทศ ข่าวเศรษฐกิจสด',
    districtTh: 'อโศก–รัชดา CBD',
    x: 224,
    z: -96,
    action: 'stock_exchange',
    accentHex: '#0ea5e9',
    radius: 24,
  },
  {
    id: 'cbd_real_estate',
    nameTh: 'ศูนย์ซื้อขายบ้านและอสังหาฯ',
    subtitleTh: 'ชมแปลนบ้านเดี่ยว 2 ชั้น พูลวิลล่า คอนโด',
    districtTh: 'ทองหล่อ–เอกมัย',
    x: 224,
    z: 96,
    action: 'real_estate',
    accentHex: '#a855f7',
    radius: 24,
  },
  {
    id: 'cbd_gas_station',
    nameTh: 'ปั๊มน้ำมัน & EV Supercharger ราชประสงค์',
    subtitleTh: 'เติมน้ำมัน ชาร์จไฟ ล้างรถ',
    districtTh: 'ราชประสงค์–เพชรบุรี',
    x: -24,
    z: -96,
    action: 'gas_station',
    accentHex: '#22c55e',
    radius: 24,
  },
  {
    id: 'cbd_job_center',
    nameTh: 'อาคารสำนักงานใหญ่ & ศูนย์อาชีพ',
    subtitleTh: 'สมัครงาน เข้ากะ ทำงานหาเงิน',
    districtTh: 'สีลม–ช่องนนทรี',
    x: -224,
    z: 96,
    action: 'job_center',
    accentHex: '#f97316',
    radius: 24,
  },
  {
    id: 'cbd_hospital',
    nameTh: 'โรงพยาบาลนานาชาติ พญาไท',
    subtitleTh: 'ตรวจสุขภาพ ฟื้นฟูร่างกายเต็ม 100%',
    districtTh: 'พญาไท–ราชวิถี',
    x: -224,
    z: -96,
    action: 'hospital',
    accentHex: '#ef4444',
    radius: 24,
  },

  // ===== 2. Multi-Branch Gas Stations & EV Charging Network (12 total) =====
  {
    id: 'gas_asoke_east',
    nameTh: 'ปั๊มน้ำมัน PTT & EV อโศก–พระราม 9',
    subtitleTh: 'น้ำมัน 95/E20/ดีเซล & หัวชาร์จ DC Fast',
    districtTh: 'อโศก–พระราม 9 CBD',
    x: 1_028,
    z: -572,
    action: 'gas_station',
    accentHex: '#22c55e',
    radius: 26,
  },
  {
    id: 'gas_sathorn_south',
    nameTh: 'ปั๊มน้ำมัน Shell V-Power สาทรใต้',
    subtitleTh: 'เบนซินพรีเมียม เติมลมยาง',
    districtTh: 'สาทร–ยานนาวา',
    x: 228,
    z: 1_228,
    action: 'gas_station',
    accentHex: '#22c55e',
    radius: 26,
  },
  {
    id: 'gas_ekkamai_east',
    nameTh: 'ปั๊มน้ำมัน Bangchak & EV เอกมัย',
    subtitleTh: 'เติมน้ำมัน ชาร์จไฟ คาเฟ่อินทนิล',
    districtTh: 'เอกมัย–พระโขนง',
    x: 1_828,
    z: -228,
    action: 'gas_station',
    accentHex: '#22c55e',
    radius: 26,
  },
  {
    id: 'gas_thonburi_pinklao',
    nameTh: 'ปั๊มน้ำมัน PTT ปิ่นเกล้า–ฝั่งธนฯ',
    subtitleTh: 'น้ำมันครบสูตร & ชาร์จ EV 24 ชม.',
    districtTh: 'เกาะฝั่งธนบุรี',
    x: -1_028,
    z: -228,
    action: 'gas_station',
    accentHex: '#22c55e',
    radius: 26,
  },
  {
    id: 'gas_thonburi_south',
    nameTh: 'ปั๊มน้ำมัน Esso วงเวียนใหญ่–ตากสิน',
    subtitleTh: 'บริการน้ำมัน & เช็คระยะเร่งด่วน',
    districtTh: 'ธนบุรีใต้–เจริญนคร',
    x: -1_428,
    z: 1_028,
    action: 'gas_station',
    accentHex: '#22c55e',
    radius: 26,
  },
  {
    id: 'gas_rangsit_north',
    nameTh: 'ปั๊มน้ำมัน & EV รังสิต–ดอนเมือง',
    subtitleTh: 'จุดเติมน้ำมันก่อนขึ้นด่วนเหนือ',
    districtTh: 'ชานเมืองเหนือ',
    x: 28,
    z: -3_388,
    action: 'gas_station',
    accentHex: '#22c55e',
    radius: 28,
  },
  {
    id: 'gas_bangna_south',
    nameTh: 'ปั๊มน้ำมัน & EV บางนา–สำโรง',
    subtitleTh: 'ปั๊มใหญ่ 8 หัวจ่าย ใกล้ทางด่วนใต้',
    districtTh: 'ชานเมืองใต้',
    x: 28,
    z: 3_388,
    action: 'gas_station',
    accentHex: '#22c55e',
    radius: 28,
  },
  {
    id: 'motorway_auto_mall',
    nameTh: 'Auto Mall & จุดพักรถวงแหวนตะวันออก',
    subtitleTh: 'ศูนย์รวมรถยุโรป ปั๊มน้ำมัน อู่จูน',
    districtTh: 'วงแหวนมอเตอร์เวย์ ตะวันออก',
    x: 5_900,
    z: -320,
    action: 'gas_station',
    accentHex: '#22c55e',
    radius: 34,
  },
  {
    id: 'gas_marina_key',
    nameTh: 'ปั๊มน้ำมัน & EV Marina Bay Key',
    subtitleTh: 'เติมเต็มถังก่อนขับเลียบหาดคาสิโน',
    districtTh: 'เกาะมารีน่า & แกรนด์คาสิโน',
    x: 1_772,
    z: 1_028,
    action: 'gas_station',
    accentHex: '#22c55e',
    radius: 26,
  },
  {
    id: 'gas_highland_west',
    nameTh: 'ปั๊มน้ำมันขุนเขาดอยสุเทพ (ก่อนขึ้นโค้ง)',
    subtitleTh: 'เช็คเบรก เติมออกเทนสูงสำหรับทางเขา',
    districtTh: 'เกาะขุนเขาดอยสุเทพ',
    x: -7_972,
    z: -28,
    action: 'gas_station',
    accentHex: '#22c55e',
    radius: 28,
  },
  {
    id: 'gas_airport_north',
    nameTh: 'ปั๊มน้ำมัน & EV ท่าอากาศยานเหนือ',
    subtitleTh: 'บริการ 24 ชม. หน้าทางเข้าอาคารผู้โดยสาร',
    districtTh: 'เกาะสนามบินเหนือ',
    x: -372,
    z: -9_172,
    action: 'gas_station',
    accentHex: '#22c55e',
    radius: 28,
  },
  {
    id: 'gas_circuit_south',
    nameTh: 'ปั๊มน้ำมัน High-Octane สนามแข่งใต้',
    subtitleTh: 'น้ำมันแข่ง 100+ ออกเทน & ชาร์จไฟแรงสูง',
    districtTh: 'ท่าเรือ–สนามแข่งใต้',
    x: -372,
    z: 9_172,
    action: 'gas_station',
    accentHex: '#22c55e',
    radius: 28,
  },

  // ===== 3. Multi-Branch Food, Street Food, Restaurants & Cafés (10 total) =====
  {
    id: 'food_victory_noodles',
    nameTh: 'ก๋วยเตี๋ยวเรืออนุสาวรีย์ฯ (เจ้าดัง)',
    subtitleTh: 'เพิ่มความอิ่ม & พลังงานราคาประหยัด',
    districtTh: 'อนุสาวรีย์ชัยฯ CBD',
    x: 172,
    z: -28,
    action: 'food',
    accentHex: '#fb923c',
    radius: 24,
  },
  {
    id: 'food_yaowarat_street',
    nameTh: 'เยาวราชสตรีทฟู้ด (เปิดค่ำ-ดึก)',
    subtitleTh: 'ข้าวหมูแดง บะหมี่เกี๊ยว เติมพลังด่วน',
    districtTh: 'เกาะฝั่งธนบุรี–เยาวราช',
    x: -972,
    z: 172,
    action: 'food',
    accentHex: '#fb923c',
    radius: 26,
  },
  {
    id: 'cafe_siam_roast',
    nameTh: 'Roast Neon Specialty Café สยาม',
    subtitleTh: 'กาแฟดริป ขนม ฟื้นฟูสตามิน่าไว',
    districtTh: 'สยาม–ปทุมวัน CBD',
    x: 428,
    z: 28,
    action: 'cafe',
    accentHex: '#c084fc',
    radius: 24,
  },
  {
    id: 'restaurant_thonglor_bistro',
    nameTh: 'Thonglor Bistro & Open Kitchen',
    subtitleTh: 'อาหารไฟน์ไดน์นิ่ง & นัดเดทสุดหรู',
    districtTh: 'ทองหล่อ–เอกมัย',
    x: 828,
    z: 428,
    action: 'restaurant',
    accentHex: '#f43f5e',
    radius: 24,
  },
  {
    id: 'food_asoke_court',
    nameTh: 'ศูนย์อาหารอโศก Terminal Food',
    subtitleTh: 'ข้าวแกง ข้าวมันไก่ ก๋วยเตี๋ยวครบจบ',
    districtTh: 'อโศก–สุขุมวิท',
    x: 628,
    z: -372,
    action: 'food',
    accentHex: '#fb923c',
    radius: 24,
  },
  {
    id: 'food_thonburi_market',
    nameTh: 'ตลาดพลู–โต้รุ่งฝั่งธนฯ',
    subtitleTh: 'อาหารตามสั่ง ของอร่อย 24 ชั่วโมง',
    districtTh: 'ธนบุรี–ตลาดพลู',
    x: -1_828,
    z: 428,
    action: 'food',
    accentHex: '#fb923c',
    radius: 26,
  },
  {
    id: 'food_rangsit_plaza',
    nameTh: 'ฟู้ดคอร์ทชานเมืองรังสิต',
    subtitleTh: 'แวะทานข้าวก่อนเดินทางเข้าเมือง',
    districtTh: 'ชานเมืองเหนือ',
    x: -268,
    z: -2_908,
    action: 'food',
    accentHex: '#fb923c',
    radius: 26,
  },
  {
    id: 'restaurant_marina_seafood',
    nameTh: 'Marina Bay Seafood Terrace',
    subtitleTh: 'ซีฟู้ดสดริมทะเล & ค็อกเทลชมวิวอ่าว',
    districtTh: 'เกาะมารีน่า & แกรนด์คาสิโน',
    x: 2_028,
    z: 1_228,
    action: 'restaurant',
    accentHex: '#f43f5e',
    radius: 26,
  },
  {
    id: 'cafe_highland_view',
    nameTh: 'คาเฟ่จุดชมวิวดอยสุเทพ',
    subtitleTh: 'จิบกาแฟร้อนท่ามกลางสายหมอกบนเขา',
    districtTh: 'เกาะขุนเขาดอยสุเทพ',
    x: -8_372,
    z: -228,
    action: 'cafe',
    accentHex: '#c084fc',
    radius: 26,
  },
  {
    id: 'food_bangsaen_coast',
    nameTh: 'ร้านข้าวต้ม & ซีฟู้ดหาดบางแสน',
    subtitleTh: 'แวะทานอาหารริมถนนเลียบชายทะเล',
    districtTh: 'หาดบางแสน–พัทยา',
    x: 13_480,
    z: -120,
    action: 'food',
    accentHex: '#fb923c',
    radius: 28,
  },

  // ===== 4. Multi-Branch Banks & ATMs (6 total) =====
  {
    id: 'bank_asoke',
    nameTh: 'ธนาคารกสิกร–สาขาอโศก CBD',
    subtitleTh: 'ฝาก-ถอนเงินสด โอนไว จัดการบัญชี',
    districtTh: 'อโศก–พระราม 9',
    x: 828,
    z: -228,
    action: 'bank',
    accentHex: '#10b981',
    radius: 24,
  },
  {
    id: 'bank_thonburi',
    nameTh: 'ธนาคารไทยพาณิชย์ สาขาฝั่งธนบุรี',
    subtitleTh: 'ฝาก-ถอน สินเชื่อรถยนต์ & บ้าน',
    districtTh: 'เกาะฝั่งธนบุรี',
    x: -1_228,
    z: 28,
    action: 'bank',
    accentHex: '#10b981',
    radius: 24,
  },
  {
    id: 'bank_marina',
    nameTh: 'ธนาคาร Private Wealth เกาะมารีน่า',
    subtitleTh: 'ฝากเงินรางวัลคาสิโน & บัญชี VIP',
    districtTh: 'เกาะมารีน่า & แกรนด์คาสิโน',
    x: 1_828,
    z: 1_228,
    action: 'bank',
    accentHex: '#10b981',
    radius: 24,
  },
  {
    id: 'bank_rangsit',
    nameTh: 'ธนาคารกรุงไทย สาขารังสิตเหนือ',
    subtitleTh: 'บริการการเงินชานเมืองเหนือ',
    districtTh: 'ชานเมืองเหนือ',
    x: 268,
    z: -2_908,
    action: 'bank',
    accentHex: '#10b981',
    radius: 24,
  },
  {
    id: 'bank_airport',
    nameTh: 'ธนาคาร & แลกเปลี่ยนเงินตราสนามบิน',
    subtitleTh: 'ฝาก-ถอน 24 ชม. ท่าอากาศยานเหนือ',
    districtTh: 'เกาะสนามบินเหนือ',
    x: -172,
    z: -9_428,
    action: 'bank',
    accentHex: '#10b981',
    radius: 26,
  },

  // ===== 5. Multi-Branch Garages & Tuning Workshops (5 total) =====
  {
    id: 'garage_thonburi_street',
    nameTh: 'อู่แต่งรถ & เซอร์วิสฝั่งธนฯ',
    subtitleTh: 'ซ่อมช่วงล่าง ปะยาง เปลี่ยนเบรก 24 ชม.',
    districtTh: 'เกาะฝั่งธนบุรี',
    x: -1_228,
    z: -372,
    action: 'garage',
    accentHex: '#38bdf8',
    radius: 26,
  },
  {
    id: 'garage_east_motorway',
    nameTh: 'อู่ซ่อมด่วน & จูนเทอร์โบวงแหวนตะวันออก',
    subtitleTh: 'ซ่อมตัวถัง เปลี่ยนยางสลิก ตั้งศูนย์',
    districtTh: 'วงแหวนตะวันออก',
    x: 2_228,
    z: -28,
    action: 'garage',
    accentHex: '#38bdf8',
    radius: 26,
  },
  {
    id: 'garage_bangna_ev',
    nameTh: 'ศูนย์ซ่อม & EV Performance บางนา',
    subtitleTh: 'อัปเกรดมอเตอร์ อินเวอร์เตอร์ แบตเตอรี่',
    districtTh: 'ชานเมืองใต้',
    x: -268,
    z: 3_388,
    action: 'garage',
    accentHex: '#38bdf8',
    radius: 26,
  },
  {
    id: 'garage_circuit_paddock',
    nameTh: 'Paddock Race Lab สนามแข่งใต้',
    subtitleTh: 'จูนไดโน่ระดับสนามแข่ง & ตั้งค่าแอร์โรว์',
    districtTh: 'ท่าเรือ–สนามแข่งใต้',
    x: -228,
    z: 9_428,
    action: 'garage',
    accentHex: '#38bdf8',
    radius: 28,
  },

  // ===== 6. Additional Hospitals / Clinics (3 total) =====
  {
    id: 'hospital_thonburi',
    nameTh: 'โรงพยาบาลศิริราช–ธนบุรี',
    subtitleTh: 'รักษาอาการบาดเจ็บ ฉุกเฉิน 24 ชม.',
    districtTh: 'เกาะฝั่งธนบุรี',
    x: -1_628,
    z: -28,
    action: 'hospital',
    accentHex: '#ef4444',
    radius: 26,
  },
  {
    id: 'hospital_bangna',
    nameTh: 'โรงพยาบาลบางนา เมดิคอล',
    subtitleTh: 'ศูนย์ฉุกเฉินโซนใต้ & ฟื้นฟูสุขภาพ',
    districtTh: 'ชานเมืองใต้',
    x: 268,
    z: 3_148,
    action: 'hospital',
    accentHex: '#ef4444',
    radius: 26,
  },

  // ===== 7. Residential Estates & Signature Destinations =====
  {
    id: 'suburb_north_village',
    nameTh: 'หมู่บ้านเดี่ยว ชานเมืองเหนือ (บ้าน 2 ชั้น)',
    subtitleTh: 'บ้านเดี่ยวมีสนามหญ้า โรงจอดรถส่วนตัว',
    districtTh: 'ชานเมืองรังสิต–ดอนเมือง',
    x: 120,
    z: -3_240,
    action: 'home_plot',
    accentHex: '#10b981',
    radius: 30,
  },
  {
    id: 'suburb_east_villa',
    nameTh: 'โครงการพูลวิลล่า เลียบชายทะเล',
    subtitleTh: 'วิลล่า 2 ชั้น ระเบียงวิวทะเลส่วนตัว',
    districtTh: 'หาดบางแสน–พัทยา',
    x: 13_460,
    z: 240,
    action: 'home_plot',
    accentHex: '#06b6d4',
    radius: 34,
  },
  {
    id: 'west_highland_mansion',
    nameTh: 'คฤหาสน์ขุนเขา ตะวันตก',
    subtitleTh: 'คฤหาสน์หรูวิวพาโนรามา ถนนขึ้นเขา',
    districtTh: 'ขุนเขาเขาใหญ่–ตะวันตก',
    x: -8_500,
    z: -480,
    action: 'home_plot',
    accentHex: '#eab308',
    radius: 36,
  },
  {
    id: 'north_airport',
    nameTh: 'ท่าอากาศยานนานาชาติ (North Airport)',
    subtitleTh: 'สนามบินใหญ่เชื่อมทางด่วนโทลล์เวย์สายเหนือ',
    districtTh: 'สนามบินนานาชาติ เหนือ',
    x: -680,
    z: -9_520,
    action: 'airport',
    accentHex: '#38bdf8',
    radius: 48,
  },
  {
    id: 'south_circuit',
    nameTh: 'สนามแข่ง Grand Circuit & ท่าเรือใต้',
    subtitleTh: 'สนามความเร็วสูงปลายทางด่วนสายใต้',
    districtTh: 'ท่าเรือ–สนามแข่งใต้',
    x: -680,
    z: 9_520,
    action: 'racetrack',
    accentHex: '#f43f5e',
    radius: 48,
  },
  {
    id: 'cbd_grand_casino',
    nameTh: 'Grand Marina Club & Casino',
    subtitleTh: 'คลับบันเทิงริมอ่าว (เข้าได้เฉพาะที่ตึกจริง)',
    districtTh: 'ท่าเรือ–มารีน่าตะวันออก',
    x: 1_900,
    z: 1_100,
    action: 'casino',
    accentHex: '#d97706',
    radius: 30,
  },
] as const;

/** All 11 Real Architectural Walk-In Home Plots synced 1:1 with REAL_ESTATE_CATALOG (each right beside a road with front driveway!). */
export const MEGA_HOME_PLOTS: readonly HomeNeighborhoodPlot[] = [
  {
    propertyId: 'prop_dorm_1',
    nameTh: 'หอพักพัดลมซอยสุขุมวิท',
    districtTh: 'ซอยตลาดเก่า CBD',
    tier: 'condo',
    x: -100,
    z: 274,
    facingYaw: 0,
    plotHalfW: 20,
    plotHalfD: 20,
  },
  {
    propertyId: 'prop_apt_1',
    nameTh: 'อพาร์ตเมนต์แอร์ลาดพร้าว-รัชดา',
    districtTh: 'สุขุมวิท–อโศก CBD',
    tier: 'condo',
    x: 100,
    z: 274,
    facingYaw: 0,
    plotHalfW: 22,
    plotHalfD: 22,
  },
  {
    propertyId: 'prop_condo_1',
    nameTh: 'คอนโดติดรถไฟฟ้า BTS อโศก (1 ห้องนอน)',
    districtTh: 'สุขุมวิท–อโศก CBD',
    tier: 'condo',
    x: 500,
    z: 274,
    facingYaw: 0,
    plotHalfW: 24,
    plotHalfD: 24,
  },
  {
    propertyId: 'prop_condo_2',
    nameTh: 'คอนโดไฮไรส์สาทร–สีลม วิวตึกมหานคร',
    districtTh: 'สาทร–สีลม CBD',
    tier: 'condo',
    x: 300,
    z: 274,
    facingYaw: 0,
    plotHalfW: 24,
    plotHalfD: 24,
  },
  {
    propertyId: 'prop_lux_1',
    nameTh: 'เพนต์เฮาส์หรูวิวแม่น้ำเจ้าพระยา',
    districtTh: 'สาทร–ริมเจ้าพระยา CBD',
    tier: 'condo',
    x: -300,
    z: 274,
    facingYaw: 0,
    plotHalfW: 26,
    plotHalfD: 26,
  },
  {
    propertyId: 'prop_lux_2',
    nameTh: 'ดูเพล็กซ์เพนต์เฮาส์ทองหล่อ Private Lift',
    districtTh: 'ทองหล่อ–เอกมัย CBD',
    tier: 'condo',
    x: 500,
    z: -274,
    facingYaw: Math.PI,
    plotHalfW: 26,
    plotHalfD: 26,
  },
  {
    propertyId: 'prop_townhome_suburb',
    nameTh: 'ทาวน์โฮม 2 ชั้น หมู่บ้านสุขุมวิทเหนือ',
    districtTh: 'ชานเมืองรังสิต–ดอนเมือง',
    tier: 'suburban_house',
    x: 120,
    z: -2_920,
    facingYaw: 0,
    plotHalfW: 26,
    plotHalfD: 26,
  },
  {
    propertyId: 'prop_house_suburb',
    nameTh: 'บ้านเดี่ยว 2 ชั้น แกรนด์บางกอกวิลเลจ',
    districtTh: 'ชานเมืองเหนือ–วิลเลจ',
    tier: 'suburban_house',
    x: 120,
    z: -3_240,
    facingYaw: 0,
    plotHalfW: 28,
    plotHalfD: 28,
  },
  {
    propertyId: 'prop_villa_1',
    nameTh: 'พูลวิลล่าโมเดิร์นริมหาดไมอามี่เบย์',
    districtTh: 'เกาะมารีน่า & ชายทะเล',
    tier: 'pool_villa',
    x: 1_900,
    z: 1_326,
    facingYaw: 0,
    plotHalfW: 30,
    plotHalfD: 30,
  },
  {
    propertyId: 'prop_mansion_1',
    nameTh: 'คฤหาสน์หรูเอกมัย–ทองหล่อ',
    districtTh: 'เกาะฝั่งธนบุรี–ริมน้ำ',
    tier: 'hillside_mansion',
    x: -1_100,
    z: 274,
    facingYaw: 0,
    plotHalfW: 32,
    plotHalfD: 32,
  },
  {
    propertyId: 'prop_mansion_2',
    nameTh: 'เมกะรีสอร์ตแมนชั่นขุนเขา (Mega Estate)',
    districtTh: 'เกาะขุนเขาดอยสุเทพ',
    tier: 'hillside_mansion',
    x: -8_500,
    z: -474,
    facingYaw: 0,
    plotHalfW: 34,
    plotHalfD: 34,
  },
] as const;

export function findHomePlotByPropertyId(propertyId: string): HomeNeighborhoodPlot {
  const exact = MEGA_HOME_PLOTS.find((p) => p.propertyId === propertyId);
  if (exact) return exact;
  if (propertyId.includes('mansion_2')) return MEGA_HOME_PLOTS[10];
  if (propertyId.includes('mansion')) return MEGA_HOME_PLOTS[9];
  if (propertyId.includes('villa')) return MEGA_HOME_PLOTS[8];
  if (propertyId.includes('house')) return MEGA_HOME_PLOTS[7];
  if (propertyId.includes('townhome')) return MEGA_HOME_PLOTS[6];
  return MEGA_HOME_PLOTS[0];
}

/** Smooth C1 parabolic vertical-curve ramp easing (zero sharp kink at touchdown/crest). */
export function computeSmoothRampY(tRaw: number, deckY: number): number {
  const t = Math.max(0, Math.min(1, tRaw));
  const e = 0.16;
  const m = 1 / (1 - e);
  let frac: number;
  if (t < e) {
    frac = (m / (2 * e)) * t * t;
  } else if (t <= 1 - e) {
    frac = 0.5 * m * e + m * (t - e);
  } else {
    const u = 1 - t;
    frac = 1 - (m / (2 * e)) * u * u;
  }
  return frac * deckY;
}

/** Organic main island coastline radius at polar angle theta (smooth, natural bays & headlands). */
export function getMainIslandRadiusAtAngle(theta: number): number {
  return (
    MAIN_ISLAND_BASE_RADIUS_M +
    620 * Math.cos(theta * 2 - 0.4) +
    380 * Math.sin(theta * 3 + 0.7) +
    210 * Math.cos(theta * 5 - 1.1)
  );
}

/** Outer archipelago islands located at the 4 cardinal tips of the 42 km ocean ring. */
export const OUTER_ARCHIPELAGO_ISLANDS = [
  { id: 'island_north', nameTh: 'เกาะสนามบินและท่าเรือเหนือ', cx: 0, cz: -ARCHIPELAGO_RING_RADIUS_M, radius: 4_200 },
  { id: 'island_south', nameTh: 'เกาะมารีน่าใต้', cx: 0, cz: ARCHIPELAGO_RING_RADIUS_M, radius: 4_200 },
  { id: 'island_east', nameTh: 'เกาะรีสอร์ตสวรรค์ตะวันออก', cx: ARCHIPELAGO_RING_RADIUS_M, cz: 0, radius: 4_200 },
  { id: 'island_west', nameTh: 'เกาะขุนเขาตะวันตก', cx: -ARCHIPELAGO_RING_RADIUS_M, cz: 0, radius: 4_200 },
] as const;

/** Analytical base terrain elevation in meters (before bridges/viaducts). Zero allocations, O(1). */
export function getBaseTerrainHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const theta = Math.atan2(z, x);
  const islandR = getMainIslandRadiusAtAngle(theta);

  // Check outer archipelago islands
  for (const isl of OUTER_ARCHIPELAGO_ISLANDS) {
    const dIsl = Math.hypot(x - isl.cx, z - isl.cz);
    if (dIsl < isl.radius) {
      const edgeT = Math.max(0, Math.min(1, (isl.radius - dIsl) / 420));
      const hill =
        edgeT *
        (4.5 + 14 * Math.max(0, Math.sin(x * 0.0009) * Math.cos(z * 0.0009)));
      return -1.6 + edgeT * 1.6 + hill;
    }
  }

  // Scenic Bangsaen–Pattaya Turquoise Beach Cove directly east of Pool Villa Resort (13460, 240)
  const coveDx = x - 13_880;
  const coveDz = z - 240;
  const coveDist = Math.hypot(coveDx * 0.85, coveDz * 0.72);
  if (x > 13_515 && z > 65 && coveDist < 340) {
    const coveT = Math.max(0, Math.min(1, (340 - coveDist) / 140));
    const shoreT = Math.max(0, Math.min(1, (x - 13_515) / 85));
    const zFade = Math.max(0, Math.min(1, (z - 65) / 55));
    return -(0.15 + coveT * 2.45) * shoreT * zFade;
  }

  // Ocean outside main island shoreline
  if (r > islandR + 220) {
    return -2.4;
  }
  if (r > islandR - 180) {
    // Gentle beach slope from y = 0 down to sea floor y = -2.4
    const t = Math.max(0, Math.min(1, (r - (islandR - 180)) / 400));
    return -2.4 * t;
  }

  // Carve winding Chao Phraya River & turquoise archipelago straits separating the 5 islands
  // Strictly below the -0.75m water surface everywhere so riverbed NEVER pokes out above water!
  const channel = queryArchipelagoWaterChannel(x, z);
  if (channel.inWater) {
    return -0.95 - channel.depthFactor * 1.85; // bank -0.95m -> deep channel -2.80m
  }

  // Sculpted Khao Yai / Vinewood Touge Mountain Ridge ([-1620..-830] x [-1620..-830]) — fades to 0 before tollways (-800) & river
  if (x > -1645 && x < -825 && z > -1650 && z < -830) {
    const distH = Math.hypot(x - -1235, z - -1240);
    if (distH < 405) {
      const t = 1 - distH / 405;
      const smooth = t * t * (3 - 2 * t);
      return 45.5 * Math.pow(smooth, 0.85);
    }
  }

  // Flat urban core & inner suburbs (r <= 6,400m) for crisp city avenues & clean intersections
  if (r <= 6_400) {
    return 0;
  }

  // Island 4 (Doi Suthep West Highland Island) & Outer Ring rolling terrain
  // Smoothly grade major highways while sculpting dramatic Doi Suthep mountain slopes & elevated highland vistas!
  const coastalFade = Math.max(0, Math.min(1, Math.abs(r - COASTAL_LOOP_RADIUS_M) / 900));
  const tollFade =
    Math.min(
      Math.max(0, Math.min(1, Math.abs(z - TOLLWAY_EW.z) / 220)),
      Math.max(0, Math.min(1, Math.abs(x - TOLLWAY_NS.x) / 260)),
      Math.max(0, Math.min(1, Math.abs(x) / 220))
    );
  const island5FlatFade =
    Math.abs(x + 400) <= 1_600 && (Math.abs(z + 9_200) <= 1_800 || Math.abs(z - 9_200) <= 1_800)
      ? 0.04
      : 1;
  const straitFade = Math.min(
    Math.max(0, Math.min(1, Math.abs(x - -6_570) / 360)),
    Math.max(0, Math.min(1, Math.abs(Math.abs(z) - 6_900) / 420))
  );
  const ringFade = Math.max(0, Math.min(1, (r - 6_400) / 950));
  const beachFade = Math.max(0, Math.min(1, (islandR - 450 - r) / 950));
  const westWeight = Math.max(0, Math.min(1, (-x - 6_650) / 1_650));

  // Scenic Doi Suthep Mountain Ridge surrounding Island 4 (gentle 8-18m highland rise along Z=0 touge road, soaring 35-72m peaks around flanks!)
  const tougeClimb =
    westWeight *
    straitFade *
    beachFade *
    coastalFade *
    (8.5 + 7.5 * Math.sin((x + 7_200) * 0.0014) + 4.5 * Math.cos(z * 0.0016));
  const rawRoadT = Math.max(
    0,
    Math.min(
      1,
      Math.min(
        (Math.abs(z) - 22) / 210,
        (Math.abs(z - TOLLWAY_EW.z) - 22) / 210,
        (Math.hypot(x - -8_500, z - -480) - 35) / 145
      )
    )
  );
  // Cubic S-curve embankment blend eliminates sharp geometric V-trench cuts on mountain flanks
  const roadCorridorMask = 0.08 + 0.92 * (rawRoadT * rawRoadT * (3 - 2 * rawRoadT));
  const peakWave =
    0.52 +
    0.34 * Math.sin(x * 0.00115 + z * 0.00088) +
    0.26 * Math.cos(x * 0.00072 - z * 0.00131) +
    0.18 * Math.sin(x * 0.0021 - z * 0.0017 + 0.6) +
    0.12 * Math.cos((x + z) * 0.0027);
  const mountainPeaks =
    westWeight *
    straitFade *
    beachFade *
    coastalFade *
    roadCorridorMask *
    Math.max(0, peakWave) *
    42.0;

  const rollingWave =
    (Math.sin(x * 0.00075) * Math.cos(z * 0.00068) + 0.55 * Math.sin((x + z) * 0.00042) + 1.2) *
    0.45;
  const generalRolling =
    ringFade *
    beachFade *
    coastalFade *
    tollFade *
    straitFade *
    island5FlatFade *
    (3.4 * rollingWave);

  return Math.max(0, generalRolling + Math.max(0, tougeClimb) + mountainPeaks);
}

/** Determine natural biome & Thai district display name at any (x, z) in the 100 km 5-island world. */
export function getMegaBiomeAt(x: number, z: number): { biome: MegaBiome; districtTh: string } {
  for (const isl of OUTER_ARCHIPELAGO_ISLANDS) {
    if (Math.hypot(x - isl.cx, z - isl.cz) < isl.radius) {
      return { biome: 'outer_island', districtTh: isl.nameTh };
    }
  }

  const r = Math.hypot(x, z);
  const theta = Math.atan2(z, x);
  const islandR = getMainIslandRadiusAtAngle(theta);

  // Scenic Bangsaen–Pattaya Beach & Cove right beside Pool Villa Resort (13460, 240)
  const coveDist = Math.hypot((x - 13_880) * 0.85, (z - 240) * 0.72);
  if (z > 65 && x > 13_560 && coveDist < 340) {
    return { biome: 'ocean', districtTh: 'อ่าวบางแสน–พูลวิลล่าชายทะเล' };
  }
  if (z > 65 && x > 13_410 && coveDist < 420 && Math.abs(r - COASTAL_LOOP_RADIUS_M) > 16) {
    return { biome: 'beach', districtTh: 'หาดบางแสน–พูลวิลล่าชายทะเล' };
  }

  if (r > islandR + 40) {
    return { biome: 'ocean', districtTh: 'อ่าวไทย–มหาสมุทรรอบหมู่เกาะ' };
  }
  if (r > islandR - 220) {
    return { biome: 'beach', districtTh: 'ชายหาดรอบเกาะ' };
  }

  // Check carved river & sea channels separating the 5 islands
  const channel = queryArchipelagoWaterChannel(x, z);
  if (channel.inWater) {
    if (channel.waterKind === 'river') {
      return { biome: 'river', districtTh: 'แม่น้ำเจ้าพระยา (Chao Phraya River)' };
    }
    return { biome: 'ocean', districtTh: 'ช่องแคบทะเลเชื่อมเกาะ' };
  }

  // Island 3: Leonida Marina & Grand Casino Key
  const dmMarina = Math.hypot(x - 1_900, z - 1_200);
  if (dmMarina <= 575) {
    return { biome: 'cbd', districtTh: 'เกาะมารีน่า & แกรนด์คาสิโน (Leonida Key)' };
  }

  const absX = Math.abs(x);
  const absZ = Math.abs(z);
  if (absX <= CBD_HALF_EXTENT_M && absZ <= CBD_HALF_EXTENT_M) {
    if (x < getChaoPhrayaRiverCenterX(z)) {
      const district = getCityDistrictAt(x, z);
      if (district.id === 'touge_vinewood_hills' || district.id === 'industrial_port_yard') {
        return { biome: 'cbd', districtTh: district.nameTh };
      }
      return { biome: 'cbd', districtTh: 'เกาะฝั่งธนบุรี & ย่านนีออนริมน้ำ' };
    }
    const district = getCityDistrictAt(x, z);
    if (district.id !== 'general_cbd') {
      return { biome: 'cbd', districtTh: district.nameTh };
    }
    if (r < 420) return { biome: 'cbd', districtTh: 'สยาม–อนุสาวรีย์ฯ CBD' };
    if (x >= 0 && z >= 0) return { biome: 'cbd', districtTh: 'ทองหล่อ–เอกมัย Luxury Strip' };
    if (x >= 0 && z < 0) return { biome: 'cbd', districtTh: 'อโศก–พระราม 9 CBD' };
    return { biome: 'cbd', districtTh: 'สาทร–ริมเจ้าพระยา CBD' };
  }

  if (Math.abs(r - OUTER_RING_MOTORWAY_RADIUS_M) <= 220) {
    return { biome: 'motorway_belt', districtTh: 'วงแหวนมอเตอร์เวย์รอบนอก' };
  }

  if (absX <= SUBURB_HALF_EXTENT_M && absZ <= SUBURB_HALF_EXTENT_M && r < OUTER_RING_MOTORWAY_RADIUS_M - 160) {
    if (x < getChaoPhrayaRiverCenterX(z)) return { biome: 'suburb', districtTh: 'เกาะฝั่งธนบุรี–ราชพฤกษ์' };
    if (z < -CBD_HALF_EXTENT_M) return { biome: 'suburb', districtTh: 'ชานเมืองเหนือ (ดอนเมือง–รังสิต)' };
    if (z > CBD_HALF_EXTENT_M) return { biome: 'suburb', districtTh: 'ชานเมืองใต้ (บางนา–สำโรง)' };
    return { biome: 'suburb', districtTh: 'ชานเมืองตะวันออก (มีนบุรี–ลาดกระบัง)' };
  }

  if (r > COASTAL_LOOP_RADIUS_M - 550) {
    return { biome: 'coast', districtTh: 'ถนนเลียบชายทะเลรอบเกาะ' };
  }
  if (x < -6_000) {
    return { biome: 'highland', districtTh: 'เกาะขุนเขาดอยสุเทพ–เส้นทางชมวิว' };
  }
  if (z < -7_100) {
    return { biome: 'motorway_belt', districtTh: 'เกาะสนามบินสุวรรณภูมิ (เหนือ)' };
  }
  if (z > 7_100) {
    return { biome: 'motorway_belt', districtTh: 'เกาะท่าเรือ & สนามแข่ง Grand Circuit (ใต้)' };
  }
  return { biome: 'suburb', districtTh: 'ปริมณฑลรอบนอก' };
}

export interface MegaRoadQuery {
  onRoad: boolean;
  roadKind: MegaRoadKind;
  /** Physical ground material underfoot (asphalt, concrete, laterite gravel, grass/soil, sand, or water). */
  surfaceType: MegaSurfaceType;
  /** Signed distance to nearest asphalt/track edge in meters (< 0 = ON road, > 0 = clear off road). */
  distToAsphaltEdge: number;
  /** Effective drivable surface elevation Y in meters (respects currentY so cars under viaduct stay on ground!). */
  groundY: number;
  /** True if the returned groundY is on an elevated tollway viaduct or ocean bridge deck. */
  isElevatedDeck: boolean;
  /** True if near a 4-way grid intersection or roundabout mouth (forbid poles/trees/lamps here!). */
  nearIntersection: boolean;
  biome: MegaBiome;
  districtTh: string;
}

/** Distance from coordinate v to nearest grid line of given spacing within [-limit, +limit]. */
function distToGridLines(v: number, spacing: number, limit: number): { dist: number; lineCoord: number } {
  const clamped = Math.max(-limit, Math.min(limit, v));
  const snapped = Math.round(clamped / spacing) * spacing;
  const bounded = Math.max(-limit, Math.min(limit, snapped));
  return { dist: Math.abs(v - bounded), lineCoord: bounded };
}

/** Compute elevated tollway deck Y along an axis (returns null if outside corridor). */
export function getTollwayDeckY(
  coordAlong: number,
  elevatedMin: number,
  elevatedMax: number,
  rampLen: number,
  deckY: number,
  minExtent: number,
  maxExtent: number
): { y: number; elevated: boolean } | null {
  if (coordAlong < minExtent || coordAlong > maxExtent) return null;
  if (coordAlong >= elevatedMin && coordAlong <= elevatedMax) {
    return { y: deckY, elevated: true };
  }
  if (coordAlong >= elevatedMin - rampLen && coordAlong < elevatedMin) {
    const t = (coordAlong - (elevatedMin - rampLen)) / rampLen;
    return { y: computeSmoothRampY(t, deckY), elevated: t > 0.15 };
  }
  if (coordAlong > elevatedMax && coordAlong <= elevatedMax + rampLen) {
    const t = (elevatedMax + rampLen - coordAlong) / rampLen;
    return { y: computeSmoothRampY(t, deckY), elevated: t > 0.15 };
  }
  // At-grade motorway extension beyond the elevated ramps
  return { y: 0, elevated: false };
}

/** Evaluate elevation of a suspension bridge deck/ramp along its travel coordinate (flush with actual shore terrain height). */
export function getSuspensionBridgeDeckY(
  bridge: SuspensionBridgeDef,
  coordAlong: number
): { y: number; onSpan: boolean } | null {
  if (coordAlong < bridge.spanStart - bridge.rampLen || coordAlong > bridge.spanEnd + bridge.rampLen) {
    return null;
  }
  if (bridge.rampLen <= 0) {
    return coordAlong >= bridge.spanStart && coordAlong <= bridge.spanEnd
      ? { y: bridge.deckY, onSpan: true }
      : null;
  }
  const startCoord = bridge.spanStart - bridge.rampLen;
  const endCoord = bridge.spanEnd + bridge.rampLen;
  const startX = bridge.axis === 'ew' ? startCoord : bridge.fixedCoord;
  const startZ = bridge.axis === 'ew' ? bridge.fixedCoord : startCoord;
  const endX = bridge.axis === 'ew' ? endCoord : bridge.fixedCoord;
  const endZ = bridge.axis === 'ew' ? bridge.fixedCoord : endCoord;
  const footStartY = Math.max(0, getBaseTerrainHeight(startX, startZ));
  const footEndY = Math.max(0, getBaseTerrainHeight(endX, endZ));
  const spanY = Math.max(bridge.deckY, footStartY + 1.2, footEndY + 1.2);

  if (coordAlong >= bridge.spanStart && coordAlong <= bridge.spanEnd) {
    return { y: spanY, onSpan: true };
  }
  if (coordAlong < bridge.spanStart) {
    const t = (coordAlong - startCoord) / bridge.rampLen;
    const s = t * t * (3 - 2 * t);
    return { y: footStartY + s * (spanY - footStartY), onSpan: t > 0.12 };
  }
  const t = (endCoord - coordAlong) / bridge.rampLen;
  const s = t * t * (3 - 2 * t);
  return { y: footEndY + s * (spanY - footEndY), onSpan: t > 0.12 };
}

/**
 * Single Source of Truth O(1) Road-First Spatial Field Query across the entire 100 km x 100 km world.
 * Guarantees exact alignment between 3D roads, suspension bridges, vehicle physics, traffic lanes, and zero-overlap prop placement.
 */
export function queryMegaRoadField(x: number, z: number, currentY = 0): MegaRoadQuery {
  const { biome, districtTh } = getMegaBiomeAt(x, z);
  const baseTerrainY = getBaseTerrainHeight(x, z);
  const waterChannel = queryArchipelagoWaterChannel(x, z);
  const r = Math.hypot(x, z);

  let minSignedDist = Infinity;
  let bestKind: MegaRoadKind = 'none';
  let nearIntersection = false;
  let surfaceY = baseTerrainY;
  let isElevatedDeck = false;

  const consider = (signedDist: number, kind: MegaRoadKind) => {
    if (signedDist < minSignedDist) {
      minSignedDist = signedDist;
      bestKind = kind;
    }
  };

  // 1. Victory Monument Grand Roundabout at (0, 0)
  const rRound = Math.hypot(x - VICTORY_ROUNDABOUT_SPEC.cx, z - VICTORY_ROUNDABOUT_SPEC.cz);
  if (rRound < VICTORY_ROUNDABOUT_SPEC.outerRadius + 24) {
    const distFromRingCenter = Math.abs(rRound - 34); // ring spans 24..44 (halfWidth = 10)
    consider(distFromRingCenter - 10, 'roundabout');
    if (rRound < VICTORY_ROUNDABOUT_SPEC.outerRadius + 16) {
      nearIntersection = true;
    }
  }

  // 2. Downtown CBD Grid (4.8 km x 4.8 km, 200m block spacing) — cleanly pauses at river/strait banks unless bridged!
  const absX = Math.abs(x);
  const absZ = Math.abs(z);
  if (!waterChannel.inWater && absX <= CBD_HALF_EXTENT_M + 30 && absZ <= CBD_HALF_EXTENT_M + 30) {
    const gx = distToGridLines(x, CBD_BLOCK_SPACING_M, CBD_HALF_EXTENT_M);
    const gz = distToGridLines(z, CBD_BLOCK_SPACING_M, CBD_HALF_EXTENT_M);
    const halfW_NS = gx.lineCoord === 0 ? 12 : 10;
    const halfW_EW = gz.lineCoord === 0 ? 12 : 10;

    // Exclude center roundabout island from straight central road stripes
    const insideRoundaboutIsland = rRound < VICTORY_ROUNDABOUT_SPEC.islandRadius - 0.5;
    const nsSuppressed = isCbdGridSuppressedAt('ns', gx.lineCoord, z);
    const ewSuppressed = isCbdGridSuppressedAt('ew', gz.lineCoord, x);
    if (!insideRoundaboutIsland) {
      if (absZ <= CBD_HALF_EXTENT_M + halfW_NS && !nsSuppressed) {
        consider(gx.dist - halfW_NS, 'cbd_avenue');
      }
      if (absX <= CBD_HALF_EXTENT_M + halfW_EW && !ewSuppressed) {
        consider(gz.dist - halfW_EW, 'cbd_avenue');
      }
    }
    if (!nsSuppressed && !ewSuppressed && gx.dist < halfW_NS + 18 && gz.dist < halfW_EW + 18) {
      nearIntersection = true;
    }
  }

  // 3. Suburban Township Grid (dry land only; terminates cleanly at riverbanks & straits)
  if (
    !waterChannel.inWater &&
    r > CBD_HALF_EXTENT_M - 30 &&
    r < OUTER_RING_MOTORWAY_RADIUS_M - 12 &&
    absX <= SUBURB_HALF_EXTENT_M + 20 &&
    absZ <= SUBURB_HALF_EXTENT_M + 20
  ) {
    const sx = distToGridLines(x, SUBURB_BLOCK_SPACING_M, SUBURB_HALF_EXTENT_M);
    const sz = distToGridLines(z, SUBURB_BLOCK_SPACING_M, SUBURB_HALF_EXTENT_M);
    const halfW = 7.2; // 14.4m spacious 2-lane + shoulder suburban avenue
    if (absX > CBD_HALF_EXTENT_M - 10 || absZ > CBD_HALF_EXTENT_M - 10) {
      consider(sx.dist - halfW, 'suburb_street');
      consider(sz.dist - halfW, 'suburb_street');
      if (sx.dist < halfW + 15 && sz.dist < halfW + 15) {
        nearIntersection = true;
      }
    }
  }

  // 3B. Island 4 (Doi Suthep Highland Township: X in [-9200..-7200], Z in [-1200..800], 200m grid)
  if (!waterChannel.inWater && x >= -9_220 && x <= -7_180 && z >= -1_220 && z <= 820) {
    const gx4 = Math.abs(x - Math.round(x / 200) * 200);
    const gz4 = Math.abs(z - Math.round(z / 200) * 200);
    const hw4 = 8.2;
    consider(gx4 - hw4, 'suburb_street');
    consider(gz4 - hw4, 'suburb_street');
    if (gx4 < hw4 + 14 && gz4 < hw4 + 14) nearIntersection = true;
  }

  // 3C. Island 5 (North Airport & South Grand Circuit Districts: X in [-1400..600], |Z| in [7400..10200], 200m grid)
  if (!waterChannel.inWater && x >= -1_420 && x <= 620 && Math.abs(z) >= 7_380 && Math.abs(z) <= 10_220) {
    const gx5 = Math.abs(x - Math.round(x / 200) * 200);
    const gz5 = Math.abs(z - Math.round(z / 200) * 200);
    const hw5 = 9.0;
    consider(gx5 - hw5, 'cbd_avenue');
    consider(gz5 - hw5, 'cbd_avenue');
    if (gx5 < hw5 + 14 && gz5 < hw5 + 14) nearIntersection = true;
  }

  // 4. Four Cardinal Arterial Boulevards (X = 0 and Z = 0) running continuously out to Coastal Loop & Ocean Causeways!
  {
    const arterialHalfW = r > 14_200 ? 12.5 : 12.0;
    const onNorthSouth = Math.abs(x) - arterialHalfW;
    const onEastWest = Math.abs(z) - arterialHalfW;
    const maxCausewayR = ARCHIPELAGO_RING_RADIUS_M + 200;
    const outsideIsland = rRound >= VICTORY_ROUNDABOUT_SPEC.islandRadius - 0.5;
    if (outsideIsland) {
      if (absZ <= maxCausewayR) {
        consider(onNorthSouth, r > 14_400 ? 'causeway' : r > CBD_HALF_EXTENT_M ? 'motorway' : 'cbd_avenue');
      }
      if (absX <= maxCausewayR) {
        consider(onEastWest, r > 14_400 ? 'causeway' : r > CBD_HALF_EXTENT_M ? 'motorway' : 'cbd_avenue');
      }
    }
    if (r > 14_060 && (onNorthSouth < 0 || onEastWest < 0)) {
      const rampT = Math.max(0, Math.min(1, (r - 14_060) / 140));
      const causewayY = computeSmoothRampY(rampT, 5.4);
      surfaceY = Math.max(surfaceY, causewayY);
      if (rampT > 0.15) isElevatedDeck = true;
    }
  }

  // 5. Outer Ring Motorway (r = 6,000m, ~37.7 km continuous 8-lane orbital highway, bridges smoothly over river!)
  {
    const ringDist = Math.abs(r - OUTER_RING_MOTORWAY_RADIUS_M) - 14.0;
    consider(ringDist, 'motorway');
    if (ringDist <= 0.5 && waterChannel.inWater) {
      surfaceY = Math.max(surfaceY, 6.2);
      isElevatedDeck = true;
    }
    if (Math.abs(r - OUTER_RING_MOTORWAY_RADIUS_M) < 34 && (Math.abs(x) < 36 || Math.abs(z) < 36 || Math.abs(z - TOLLWAY_EW.z) < 36 || Math.abs(x - TOLLWAY_NS.x) < 36)) {
      nearIntersection = true;
    }
  }

  // 6. Grand Coastal Island Loop (r = 13,600m, ~85.4 km continuous oceanfront highway, width 20m)
  {
    const coastalDist = Math.abs(r - COASTAL_LOOP_RADIUS_M) - 10.0;
    consider(coastalDist, 'coastal_highway');
    if (coastalDist < 0) {
      surfaceY = Math.max(surfaceY, 0.35);
    }
  }

  // 7. Outer Archipelago Ocean Causeway Ring (r = 42,000m, ~264 km endless ocean highway loop!)
  {
    const archDist = Math.abs(r - ARCHIPELAGO_RING_RADIUS_M) - 12.0;
    consider(archDist, 'causeway');
    if (archDist < 0) {
      surfaceY = Math.max(surfaceY, 5.2);
      isElevatedDeck = true;
    }
  }

  // 8. Elevated East-West & North-South Cross-Island Tollways (24 km each, smooth C1 ramps, real toll plazas)
  // Skip tollway-water cliff override when an explicit SUSPENSION_BRIDGES ramp/span owns that corridor crossing!
  const isCoveredByTollBridge = (axis: 'ew' | 'ns', along: number): boolean => {
    const fixed = axis === 'ew' ? TOLLWAY_EW.z : TOLLWAY_NS.x;
    for (let bi = 0; bi < SUSPENSION_BRIDGES.length; bi++) {
      const br = SUSPENSION_BRIDGES[bi];
      if (br.axis === axis && Math.abs(br.fixedCoord - fixed) < 5 && br.rampLen > 0) {
        if (along >= br.spanStart - br.rampLen && along <= br.spanEnd + br.rampLen) return true;
      }
    }
    return false;
  };

  {
    const ewLat = Math.abs(z - TOLLWAY_EW.z) - TOLLWAY_EW.halfWidth;
    if (ewLat <= 25 || ewLat < minSignedDist) {
      const ewDeck = getTollwayDeckY(
        x,
        TOLLWAY_EW.elevatedMinX,
        TOLLWAY_EW.elevatedMaxX,
        TOLLWAY_EW.rampLen,
        TOLLWAY_EW.deckY,
        TOLLWAY_EW.minX,
        TOLLWAY_EW.maxX
      );
      if (ewDeck && !isCoveredByTollBridge('ew', x)) {
        consider(ewLat, 'tollway');
        if (ewLat <= 0.5) {
          const refGround = waterChannel.inWater ? 0 : baseTerrainY;
          const targetDeckY = refGround + (waterChannel.inWater ? Math.max(ewDeck.y, TOLLWAY_EW.deckY) : ewDeck.y);
          // Prevent teleporting onto elevated deck when driving underneath on dry land; over water always ride bridge deck!
          if (waterChannel.inWater || !ewDeck.elevated || currentY >= targetDeckY - 2.6 || targetDeckY <= baseTerrainY + 0.45) {
            surfaceY = Math.max(surfaceY, targetDeckY);
            if ((ewDeck.elevated || waterChannel.inWater) && targetDeckY > refGround + 1.2) {
              isElevatedDeck = true;
              bestKind = 'tollway';
            }
          }
        }
      }
    }

    const nsLat = Math.abs(x - TOLLWAY_NS.x) - TOLLWAY_NS.halfWidth;
    if (nsLat <= 25 || nsLat < minSignedDist) {
      const nsDeck = getTollwayDeckY(
        z,
        TOLLWAY_NS.elevatedMinZ,
        TOLLWAY_NS.elevatedMaxZ,
        TOLLWAY_NS.rampLen,
        TOLLWAY_NS.deckY,
        TOLLWAY_NS.minZ,
        TOLLWAY_NS.maxZ
      );
      if (nsDeck && !isCoveredByTollBridge('ns', z)) {
        consider(nsLat, 'tollway');
        if (nsLat <= 0.5) {
          const refGround = waterChannel.inWater ? 0 : baseTerrainY;
          const targetDeckY = refGround + (waterChannel.inWater ? Math.max(nsDeck.y, TOLLWAY_NS.deckY) : nsDeck.y);
          if (waterChannel.inWater || !nsDeck.elevated || currentY >= targetDeckY - 2.6 || targetDeckY <= baseTerrainY + 0.45) {
            surfaceY = Math.max(surfaceY, targetDeckY);
            if ((nsDeck.elevated || waterChannel.inWater) && targetDeckY > refGround + 1.2) {
              isElevatedDeck = true;
              bestKind = 'tollway';
            }
          }
        }
      }
    }

    if (Math.abs(x - TOLLWAY_NS.x) < 34 && Math.abs(z - TOLLWAY_EW.z) < 34) {
      nearIntersection = true;
    }

    // 8B. Express Side Slip On-Ramps / Off-Ramps (skip entirely when far from both tollway axes!)
    if (ewLat < 95 || nsLat < 95) {
      for (let ri = 0; ri < TOLLWAY_SIDE_RAMPS.length; ri++) {
        const ramp = TOLLWAY_SIDE_RAMPS[ri];
        const hit = sampleTollwaySideRamp(ramp, x, z);
        if (!hit) continue;
        consider(hit.latDist, 'tollway');
        if (hit.latDist <= 0.65) {
          const targetRampY = baseTerrainY + hit.y;
          // Allow climbing smoothly from ground (y=0) up to 7.2m without ever snapping from below an overhead merge apron
          if (hit.y <= 1.2 || currentY >= targetRampY - 2.6) {
            surfaceY = Math.max(surfaceY, targetRampY);
            if (hit.y > 0.8) {
              isElevatedDeck = true;
              bestKind = 'tollway';
            }
          }
        }
      }
    }

    // 8C. Sweeping Curved Elevated Interchange Loops at (-800, -800) connecting EW <-> NS tollways
    const dxIc = x - TOLLWAY_NS.x;
    const dzIc = z - TOLLWAY_EW.z;
    if (Math.abs(dxIc) < 195 && Math.abs(dzIc) < 195) {
      for (let li = 0; li < TOLLWAY_INTERCHANGE_LOOPS.length; li++) {
        const loop = TOLLWAY_INTERCHANGE_LOOPS[li];
        const ldx = x - loop.cx;
        const ldz = z - loop.cz;
        const lr = Math.hypot(ldx, ldz);
        const radDist = Math.abs(lr - loop.radius) - loop.halfWidth;
        if (radDist > 8) continue;
        let ang = Math.atan2(ldz, ldx);
        if (ang < 0) ang += Math.PI * 2;
        if (ang >= loop.startAngle - 0.06 && ang <= loop.endAngle + 0.06) {
          consider(radDist, 'tollway');
          if (radDist <= 0.6 && currentY >= loop.deckY - 2.8) {
            surfaceY = Math.max(surfaceY, loop.deckY);
            isElevatedDeck = true;
            bestKind = 'tollway';
          }
        }
      }
    }
    // 8D. Handcrafted Curved Spline Roads (Chao Phraya S-Curve, Touge Pass, Sukhumvit Crescent, Asoke Parkway, Coastal S-Curve)
    if (
      x >= HANDCRAFTED_SPLINE_BOUNDS.minX &&
      x <= HANDCRAFTED_SPLINE_BOUNDS.maxX &&
      z >= HANDCRAFTED_SPLINE_BOUNDS.minZ &&
      z <= HANDCRAFTED_SPLINE_BOUNDS.maxZ
    ) {
      const spHit = querySplineRoadAt(x, z, 12);
      if (spHit) {
        consider(spHit.signedEdgeDist, spHit.road.isMountainTouge ? 'motorway' : 'cbd_avenue');
        if (spHit.signedEdgeDist <= 0.6) {
          const targetSpY = spHit.elevationY;
          if (!spHit.road.isMountainTouge || targetSpY <= baseTerrainY + 1.8 || currentY >= targetSpY - 4.0) {
            surfaceY = Math.max(surfaceY, targetSpY);
            if (targetSpY > baseTerrainY + 1.4) {
              isElevatedDeck = true;
            }
          }
        }
      }
    }
  }

  // 8B. Compacted Red-Ochre Laterite Dirt & Gravel Roads (ถนนลูกรังในเขตชนบทและเชิงเขา)
  if (!waterChannel.inWater && biome !== 'cbd') {
    for (let i = 0; i < LATERITE_TRACK_SEGMENTS.length; i++) {
      const seg = LATERITE_TRACK_SEGMENTS[i];
      const dx = seg.x2 - seg.x1;
      const dz = seg.z2 - seg.z1;
      const lenSq = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - seg.x1) * dx + (z - seg.z1) * dz) / lenSq));
      const px = seg.x1 + dx * t;
      const pz = seg.z1 + dz * t;
      const dTrack = Math.hypot(x - px, z - pz) - seg.halfWidth;
      consider(dTrack, 'laterite_track');
    }
  }

  // 9. Iconic Cable-Stayed Suspension Bridges & Marina Arches spanning the Chao Phraya River & Sea Channels
  for (let i = 0; i < SUSPENSION_BRIDGES.length; i++) {
    const br = SUSPENSION_BRIDGES[i];
    const latDist = (br.axis === 'ew' ? Math.abs(z - br.fixedCoord) : Math.abs(x - br.fixedCoord)) - br.halfWidth;
    if (latDist > 20 || (latDist > 0.6 && latDist >= minSignedDist)) continue;
    const along = br.axis === 'ew' ? x : z;
    const deck = getSuspensionBridgeDeckY(br, along);
    if (!deck) continue;
    const isTollBridge =
      (br.axis === 'ew' && br.fixedCoord === TOLLWAY_EW.z) ||
      (br.axis === 'ns' && br.fixedCoord === TOLLWAY_NS.x);
    consider(latDist, isTollBridge ? 'tollway' : 'causeway');
    if (latDist <= 0.6) {
      const isApproachFlat = deck.y <= Math.max(0, baseTerrainY) + 0.65;
      // Only snap onto elevated bridge deck if over water, on ramp foot, or already elevated near deck height!
      if (waterChannel.inWater || isApproachFlat || currentY >= deck.y - 2.8) {
        surfaceY = Math.max(surfaceY, deck.y);
        if (deck.onSpan && (waterChannel.inWater || deck.y > baseTerrainY + 0.65)) {
          isElevatedDeck = true;
        }
      }
    }
  }

  const onRoad = minSignedDist <= 0;
  const resolvedKind: MegaRoadKind = onRoad ? (bestKind as MegaRoadKind) : 'none';
  let surfaceType: MegaSurfaceType;
  if (isElevatedDeck) {
    surfaceType = 'asphalt';
  } else if (waterChannel.inWater || biome === 'river' || biome === 'ocean') {
    surfaceType = 'water';
  } else if (onRoad) {
    surfaceType = resolvedKind === 'laterite_track' ? 'laterite' : 'asphalt';
  } else if (biome === 'beach') {
    surfaceType = 'sand';
  } else if (biome === 'cbd') {
    surfaceType = 'concrete';
  } else {
    surfaceType = 'grass';
  }

  return {
    onRoad,
    roadKind: resolvedKind,
    surfaceType,
    distToAsphaltEdge: minSignedDist,
    groundY: surfaceY,
    isElevatedDeck,
    nearIntersection,
    biome,
    districtTh,
  };
}

/** Strict Road-First & Waterfront Exclusion check for buildings & house footprints (0 buildings on roads or in water). */
export function canPlaceBuildingFootprint(
  cx: number,
  cz: number,
  halfW: number,
  halfD: number,
  minRoadClearance = 5.5
): boolean {
  const waterMargin = 10;
  const probes: Array<[number, number]> = [
    [cx, cz],
    [cx - halfW, cz - halfD],
    [cx + halfW, cz - halfD],
    [cx - halfW, cz + halfD],
    [cx + halfW, cz + halfD],
    [cx - halfW - waterMargin, cz],
    [cx + halfW + waterMargin, cz],
    [cx, cz - halfD - waterMargin],
    [cx, cz + halfD + waterMargin],
  ];
  for (let i = 0; i < probes.length; i++) {
    const [px, pz] = probes[i];
    const q = queryMegaRoadField(px, pz, 0);
    if (q.biome === 'ocean' || q.biome === 'beach' || q.biome === 'river') return false;
    // Check road clearance on inner building footprint corners (indices 0..4)
    if (i <= 4 && q.distToAsphaltEdge < minRoadClearance) return false;
  }
  // Keep Victory Monument plaza clear
  if (Math.hypot(cx, cz) < VICTORY_ROUNDABOUT_SPEC.outerRadius + Math.max(halfW, halfD) + 8) {
    return false;
  }
  return true;
}

/** Strict Road-First Exclusion check for roadside trees, streetlamps, and signals (0% chance on asphalt or water!). */
export function canPlaceRoadsideProp(
  x: number,
  z: number,
  kind: 'lamp' | 'tree' | 'signal'
): boolean {
  const q = queryMegaRoadField(x, z, 0);
  if (q.biome === 'ocean' || q.biome === 'river') return false;
  if (q.onRoad) return false;
  if (kind === 'signal') {
    return q.distToAsphaltEdge >= 1.4 && q.distToAsphaltEdge <= 4.2;
  }
  if (q.nearIntersection) return false;
  if (kind === 'lamp') {
    return q.distToAsphaltEdge >= 1.6 && q.distToAsphaltEdge <= 3.6;
  }
  // Trees require generous sidewalk/park clearance so trunks & canopies never intrude into driving lanes!
  return q.distToAsphaltEdge >= 4.2;
}

/** Deterministic PRNG for chunk building/tree/prop generation (100% repeatable across revisits). */
export function hashChunkSeed(cx: number, cz: number, salt = 0): () => number {
  let s = ((cx * 374761393) ^ (cz * 668265263) ^ (salt * 1442695041)) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Find nearest Toll Plaza within trigger distance (for animated barrier gate & automatic Easy Pass). */
export function findNearbyTollPlaza(x: number, z: number, maxDist = 24): TollPlazaDef | null {
  let best: TollPlazaDef | null = null;
  let bestD = maxDist;
  for (const tp of TOLL_PLAZAS) {
    const d = Math.hypot(x - tp.x, z - tp.z);
    if (d < bestD) {
      bestD = d;
      best = tp;
    }
  }
  return best;
}

/** Convert world coordinates to streaming chunk indices (cx, cz). */
export function worldToChunkCoords(x: number, z: number): { cx: number; cz: number } {
  return {
    cx: Math.floor(x / CHUNK_SIZE_M),
    cz: Math.floor(z / CHUNK_SIZE_M),
  };
}

/** Estimate real driving time in minutes for a route distance at average speed km/h. */
export function estimateDriveMinutes(distanceMeters: number, avgSpeedKmH = 120): number {
  return (distanceMeters / 1000 / Math.max(10, avgSpeedKmH)) * 60;
}

/** Canonical open-road spawn on the 24m-wide CBD Grand Boulevard northbound lane (70m south of Victory Monument). */
export const DEFAULT_ROAD_SPAWN = {
  x: -4.2,
  z: 115,
  yaw: Math.PI,
} as const;

/**
 * True circular collision resolver for the Victory Monument central island so vehicles
 * glide smoothly around the curved roundabout without invisible square-box corners jutting onto the road.
 */
export function resolveRoundaboutCircleCollision(
  x: number,
  z: number,
  radius: number
): { x: number; z: number; collided: boolean; normalX: number; normalZ: number } {
  const dx = x - VICTORY_ROUNDABOUT_SPEC.cx;
  const dz = z - VICTORY_ROUNDABOUT_SPEC.cz;
  const dist = Math.hypot(dx, dz);
  const minDist = VICTORY_ROUNDABOUT_SPEC.islandRadius - 0.6 + radius;
  if (dist >= minDist) {
    return { x, z, collided: false, normalX: 0, normalZ: 0 };
  }
  const nx = dist > 0.001 ? dx / dist : 0;
  const nz = dist > 0.001 ? dz / dist : 1;
  return {
    x: VICTORY_ROUNDABOUT_SPEC.cx + nx * minDist,
    z: VICTORY_ROUNDABOUT_SPEC.cz + nz * minDist,
    collided: true,
    normalX: nx,
    normalZ: nz,
  };
}

/**
 * Guarantees a vehicle teleport or new-game spawn never lands inside the Victory Monument island
 * or facing straight into an obstacle.
 */
export function resolveSafeVehicleSpawn(
  x: number,
  z: number,
  yaw?: number
): { x: number; z: number; yaw: number } {
  const distToMonument = Math.hypot(x - VICTORY_ROUNDABOUT_SPEC.cx, z - VICTORY_ROUNDABOUT_SPEC.cz);
  if (distToMonument < VICTORY_ROUNDABOUT_SPEC.islandRadius + 5) {
    return {
      x: DEFAULT_ROAD_SPAWN.x,
      z: DEFAULT_ROAD_SPAWN.z,
      yaw: yaw ?? DEFAULT_ROAD_SPAWN.yaw,
    };
  }
  return { x, z, yaw: yaw ?? Math.PI };
}

/**
 * Pure camera-relative on-foot movement math (decoupled from playerHeading so walking in any direction
 * NEVER feeds back into camera yaw and NEVER spins the player in circles).
 * Convention: camYaw = Math.PI faces North (-Z), screen-right is (+X).
 * forwardInput > 0 walks away from camera; rightInput > 0 walks toward screen-right.
 */
export function computeOnFootMoveVector(
  camYaw: number,
  forwardInput: number,
  rightInput: number
): { dirX: number; dirZ: number; mag: number; targetHeading: number } {
  const mag = Math.hypot(forwardInput, rightInput);
  if (mag <= 0.0001) {
    return { dirX: 0, dirZ: 0, mag: 0, targetHeading: camYaw };
  }
  const fx = Math.sin(camYaw);
  const fz = Math.cos(camYaw);
  const rx = -fz;
  const rz = fx;
  const nf = forwardInput / mag;
  const nr = rightInput / mag;
  const rawX = fx * nf + rx * nr;
  const rawZ = fz * nf + rz * nr;
  const len = Math.hypot(rawX, rawZ) || 1;
  const dirX = rawX / len;
  const dirZ = rawZ / len;
  return {
    dirX,
    dirZ,
    mag: Math.min(1, mag),
    targetHeading: Math.atan2(dirX, dirZ),
  };
}

/**
 * Exact 2D Separating Axis Theorem (SAT) Oriented Bounding Box collision between two vehicles.
 * Replaces oversized circular hitboxes so adjacent-lane overtaking has ZERO phantom mid-air collisions!
 */
export function checkVehicleObbCollision(
  ax: number,
  az: number,
  aHeading: number,
  aHalfW: number,
  aHalfL: number,
  bx: number,
  bz: number,
  bHeading: number,
  bHalfW: number,
  bHalfL: number
): { collided: boolean; overlap: number; normalX: number; normalZ: number } {
  const dx = ax - bx;
  const dz = az - bz;
  const maxDist = aHalfW + aHalfL + bHalfW + bHalfL;
  if (dx * dx + dz * dz > maxDist * maxDist) {
    return { collided: false, overlap: 0, normalX: 0, normalZ: 0 };
  }

  const aFwdX = Math.sin(aHeading);
  const aFwdZ = Math.cos(aHeading);
  const aRightX = aFwdZ;
  const aRightZ = -aFwdX;

  const bFwdX = Math.sin(bHeading);
  const bFwdZ = Math.cos(bHeading);
  const bRightX = bFwdZ;
  const bRightZ = -bFwdX;

  const axes: Array<[number, number]> = [
    [aRightX, aRightZ],
    [aFwdX, aFwdZ],
    [bRightX, bRightZ],
    [bFwdX, bFwdZ],
  ];

  let minOverlap = Infinity;
  let bestNx = 0;
  let bestNz = 0;

  for (let i = 0; i < axes.length; i++) {
    const nx = axes[i][0];
    const nz = axes[i][1];
    const projA =
      Math.abs(aRightX * nx + aRightZ * nz) * aHalfW +
      Math.abs(aFwdX * nx + aFwdZ * nz) * aHalfL;
    const projB =
      Math.abs(bRightX * nx + bRightZ * nz) * bHalfW +
      Math.abs(bFwdX * nx + bFwdZ * nz) * bHalfL;
    const centerProj = dx * nx + dz * nz;
    const overlap = projA + projB - Math.abs(centerProj);
    if (overlap <= 0) {
      return { collided: false, overlap: 0, normalX: 0, normalZ: 0 };
    }
    if (overlap < minOverlap) {
      minOverlap = overlap;
      const sign = centerProj >= 0 ? 1 : -1;
      bestNx = nx * sign;
      bestNz = nz * sign;
    }
  }

  return { collided: true, overlap: minOverlap, normalX: bestNx, normalZ: bestNz };
}

/**
 * Exact 2D SAT Oriented Bounding Box vs Axis-Aligned Building Collider resolver.
 * Uses true vehicle half-width (~0.88m) & half-length (~2.02m) so cars can drive within centimeters
 * of building facades without hitting invisible phantom barriers.
 */
export function resolveVehicleObbBuildingCollisions(
  x: number,
  z: number,
  heading: number,
  halfW: number,
  halfL: number,
  colliders: ReadonlyArray<{ minX: number; maxX: number; minZ: number; maxZ: number }>
): { x: number; z: number; collided: boolean; normalX: number; normalZ: number } {
  let curX = x;
  let curZ = z;
  let collided = false;
  let hitNx = 0;
  let hitNz = 0;

  for (let pass = 0; pass < 2; pass++) {
    let anyPassHit = false;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const bHalfW = (c.maxX - c.minX) * 0.5;
      const bHalfD = (c.maxZ - c.minZ) * 0.5;
      const bx = c.minX + bHalfW;
      const bz = c.minZ + bHalfD;
      const res = checkVehicleObbCollision(
        curX,
        curZ,
        heading,
        halfW,
        halfL,
        bx,
        bz,
        0,
        bHalfW,
        bHalfD
      );
      if (res.collided && res.overlap > 0.001) {
        curX += res.normalX * (res.overlap + 0.015);
        curZ += res.normalZ * (res.overlap + 0.015);
        collided = true;
        anyPassHit = true;
        hitNx = res.normalX;
        hitNz = res.normalZ;
      }
    }
    if (!anyPassHit) break;
  }

  return { x: curX, z: curZ, collided, normalX: hitNx, normalZ: hitNz };
}

export interface WorldBoundaryResult {
  x: number;
  z: number;
  collided: boolean;
  normalX: number;
  normalZ: number;
  barrierLabelTh: string;
}

/**
 * Analytical boundary constraints for suspension bridge railings, elevated tollway barriers,
 * ocean causeway guardrails, and non-beach waterfront bulkheads.
 * Avoids thousands of primitive box colliders while keeping elevated decks, bridge entrances,
 * ground underpasses, and outer coastal beaches 100% accessible.
 */
export function resolveWorldSafetyBoundaries(
  x: number,
  z: number,
  curY: number,
  halfRadius: number,
  prevX?: number,
  prevZ?: number
): WorldBoundaryResult {
  let curX = x;
  let curZ = z;
  let collided = false;
  let normalX = 0;
  let normalZ = 0;
  let barrierLabelTh = '';

  const waterNow = queryArchipelagoWaterChannel(curX, curZ);

  // 1. Suspension Bridge Railings (active when on deck/upper ramp or spanning water)
  let onBridgeDeck = false;
  for (let i = 0; i < SUSPENSION_BRIDGES.length; i++) {
    const br = SUSPENSION_BRIDGES[i];
    const along = br.axis === 'ew' ? curX : curZ;
    const deck = getSuspensionBridgeDeckY(br, along);
    if (!deck) continue;
    const latRaw = br.axis === 'ew' ? curZ - br.fixedCoord : curX - br.fixedCoord;
    const absLat = Math.abs(latRaw);
    const maxAllowedLat = Math.max(2.0, br.halfWidth - 0.55 - halfRadius);

    // Only enforce railings when entity is actually elevated on the bridge deck/ramp (never block lower ground roads!)
    const elevatedOnThisBridge =
      deck.y > 1.4 && (waterNow.inWater || curY >= deck.y - 2.6);
    if (elevatedOnThisBridge && absLat <= br.halfWidth + 2.8) {
      onBridgeDeck = true;
      if (absLat > maxAllowedLat) {
        const sign = latRaw >= 0 ? 1 : -1;
        const clamped = br.fixedCoord + sign * maxAllowedLat;
        if (br.axis === 'ew') {
          curZ = clamped;
          normalX = 0;
          normalZ = -sign;
        } else {
          curX = clamped;
          normalX = -sign;
          normalZ = 0;
        }
        collided = true;
        barrierLabelTh = 'ราวกันตกสะพานแขวน';
      }
    }
  }

  // 2. Elevated Tollway Barriers (EW at z=-800, NS at x=-800) — exclude tollway-to-tollway cross junction
  const inTollInterchange =
    Math.abs(curX - TOLLWAY_NS.x) < TOLLWAY_NS.halfWidth + 6 &&
    Math.abs(curZ - TOLLWAY_EW.z) < TOLLWAY_EW.halfWidth + 6;
  let onElevatedTollway = false;

  const isInSideRampMerge = (axis: 'ew' | 'ns', along: number, side: number): TollwaySideRampDef | null => {
    for (let ri = 0; ri < TOLLWAY_SIDE_RAMPS.length; ri++) {
      const rp = TOLLWAY_SIDE_RAMPS[ri];
      if (rp.axis !== axis || rp.side !== side) continue;
      const dir = rp.topCoord >= rp.groundCoord ? 1 : -1;
      const rampLen = Math.abs(rp.topCoord - rp.groundCoord);
      const prog = (along - rp.groundCoord) * dir;
      if (prog >= rampLen - 8 && prog <= rampLen + rp.mergeLen + 6) return rp;
    }
    return null;
  };

  if (!inTollInterchange && !onBridgeDeck) {
    const ewDeck = getTollwayDeckY(
      curX,
      TOLLWAY_EW.elevatedMinX,
      TOLLWAY_EW.elevatedMaxX,
      TOLLWAY_EW.rampLen,
      TOLLWAY_EW.deckY,
      TOLLWAY_EW.minX,
      TOLLWAY_EW.maxX
    );
    if (ewDeck && (ewDeck.elevated || waterNow.inWater)) {
      const latRaw = curZ - TOLLWAY_EW.z;
      const absLat = Math.abs(latRaw);
      const sign = latRaw >= 0 ? 1 : -1;
      const mergeRamp = isInSideRampMerge('ew', curX, sign);
      const maxAllowed = mergeRamp
        ? TOLLWAY_SIDE_RAMP_CENTER_OFFSET_M + mergeRamp.halfWidth - 0.55 - halfRadius
        : Math.max(2.0, TOLLWAY_EW.halfWidth - 0.65 - halfRadius);
      const isUpOnDeck = waterNow.inWater || curY >= Math.max(2.0, ewDeck.y - 2.4);
      const checkSpan = mergeRamp ? TOLLWAY_SIDE_RAMP_CENTER_OFFSET_M + mergeRamp.halfWidth + 2.5 : TOLLWAY_EW.halfWidth + 3.0;
      if (isUpOnDeck && absLat <= checkSpan) {
        onElevatedTollway = true;
        if (absLat > maxAllowed) {
          curZ = TOLLWAY_EW.z + sign * maxAllowed;
          normalX = 0;
          normalZ = -sign;
          collided = true;
          barrierLabelTh = 'แบริเออร์ทางด่วนโทลล์เวย์';
        }
      }
    }

    const nsDeck = getTollwayDeckY(
      curZ,
      TOLLWAY_NS.elevatedMinZ,
      TOLLWAY_NS.elevatedMaxZ,
      TOLLWAY_NS.rampLen,
      TOLLWAY_NS.deckY,
      TOLLWAY_NS.minZ,
      TOLLWAY_NS.maxZ
    );
    if (nsDeck && (nsDeck.elevated || waterNow.inWater)) {
      const latRaw = curX - TOLLWAY_NS.x;
      const absLat = Math.abs(latRaw);
      const sign = latRaw >= 0 ? 1 : -1;
      const mergeRamp = isInSideRampMerge('ns', curZ, sign);
      const maxAllowed = mergeRamp
        ? TOLLWAY_SIDE_RAMP_CENTER_OFFSET_M + mergeRamp.halfWidth - 0.55 - halfRadius
        : Math.max(2.0, TOLLWAY_NS.halfWidth - 0.65 - halfRadius);
      const isUpOnDeck = waterNow.inWater || curY >= Math.max(2.0, nsDeck.y - 2.4);
      const checkSpan = mergeRamp ? TOLLWAY_SIDE_RAMP_CENTER_OFFSET_M + mergeRamp.halfWidth + 2.5 : TOLLWAY_NS.halfWidth + 3.0;
      if (isUpOnDeck && absLat <= checkSpan) {
        onElevatedTollway = true;
        if (absLat > maxAllowed) {
          curX = TOLLWAY_NS.x + sign * maxAllowed;
          normalX = -sign;
          normalZ = 0;
          collided = true;
          barrierLabelTh = 'แบริเออร์ทางด่วนโทลล์เวย์';
        }
      }
    }
  }

  // 3. Ocean Causeway Guardrails (Cardinal causeways outside r > 14,200m & Outer Archipelago Ring r = 42,000m)
  const rNow = Math.hypot(curX, curZ);
  let onCauseway = false;
  if (rNow > 14_200 && curY >= 2.2) {
    const nearArchRing = Math.abs(rNow - ARCHIPELAGO_RING_RADIUS_M) < 16;
    const nearNS = Math.abs(curX) < 16 && Math.abs(curZ) <= ARCHIPELAGO_RING_RADIUS_M + 100;
    const nearEW = Math.abs(curZ) < 16 && Math.abs(curX) <= ARCHIPELAGO_RING_RADIUS_M + 100;
    const atCausewayJunction = nearArchRing && (nearNS || nearEW);
    if (!atCausewayJunction) {
      if (nearNS) {
        onCauseway = true;
        const maxLat = Math.max(2.0, 12.5 - 0.65 - halfRadius);
        if (Math.abs(curX) > maxLat) {
          const sign = curX >= 0 ? 1 : -1;
          curX = sign * maxLat;
          normalX = -sign;
          normalZ = 0;
          collided = true;
          barrierLabelTh = 'ราวกันตกสะพานข้ามมหาสมุทร';
        }
      } else if (nearEW) {
        onCauseway = true;
        const maxLat = Math.max(2.0, 12.5 - 0.65 - halfRadius);
        if (Math.abs(curZ) > maxLat) {
          const sign = curZ >= 0 ? 1 : -1;
          curZ = sign * maxLat;
          normalX = 0;
          normalZ = -sign;
          collided = true;
          barrierLabelTh = 'ราวกันตกสะพานข้ามมหาสมุทร';
        }
      } else if (nearArchRing) {
        onCauseway = true;
        const maxDrift = Math.max(2.0, 12.0 - 0.65 - halfRadius);
        const radialDiff = rNow - ARCHIPELAGO_RING_RADIUS_M;
        if (Math.abs(radialDiff) > maxDrift) {
          const sign = radialDiff >= 0 ? 1 : -1;
          const targetR = ARCHIPELAGO_RING_RADIUS_M + sign * maxDrift;
          const invR = 1 / Math.max(1, rNow);
          curX = curX * invR * targetR;
          curZ = curZ * invR * targetR;
          normalX = -(curX * invR) * sign;
          normalZ = -(curZ * invR) * sign;
          collided = true;
          barrierLabelTh = 'ราวกันตกวงแหวนมหาสมุทร';
        }
      }
    }
  }

  // 4. Waterfront Bulkhead Boundaries (Chao Phraya River & Island Straits)
  // Prevents vehicles/players on dry land from driving through concrete waterfront bulkheads into carved channels,
  // while leaving elevated bridges, tollways, and outer sandy beaches freely traversable.
  if (!onBridgeDeck && !onElevatedTollway && !onCauseway) {
    const rqAfter = queryMegaRoadField(curX, curZ, curY);
    const channelAfter = queryArchipelagoWaterChannel(curX, curZ);
    if (!rqAfter.isElevatedDeck && channelAfter.inWater) {
      const refX = typeof prevX === 'number' ? prevX : curX;
      const refZ = typeof prevZ === 'number' ? prevZ : curZ;
      const refWater = queryArchipelagoWaterChannel(refX, refZ);
      const bulkheadPad = 1.45 + halfRadius;

      // Determine analytical dry-land normal for the violated channel
      if (channelAfter.waterKind === 'river' && Math.abs(curZ) <= 6_900) {
        const rCx = getChaoPhrayaRiverCenterX(curZ);
        const rHw = getChaoPhrayaRiverHalfWidth(curZ);
        const sideSign = refX >= rCx ? 1 : -1;
        curX = rCx + sideSign * (rHw + bulkheadPad);
        normalX = sideSign;
        normalZ = 0;
        collided = true;
        barrierLabelTh = 'แนวเขื่อนกันตลิ่งแม่น้ำเจ้าพระยา';
      } else {
        // Marina Lagoon Strait, West Emerald Strait, or North/South Airport-Harbor Straits
        const dm = Math.hypot(curX - 1_900, curZ - 1_200);
        const mAngle = Math.atan2(curZ - 1_200, curX - 1_900);
        const mInner = 540 + 38 * Math.sin(mAngle * 3 + 0.5);
        const mOuter = mInner + 185;
        if (dm > mInner - 5 && dm < mOuter + 5) {
          const refDm = Math.hypot(refX - 1_900, refZ - 1_200);
          const pushOut = refDm >= (mInner + mOuter) * 0.5;
          const targetR = pushOut ? mOuter + bulkheadPad : Math.max(10, mInner - bulkheadPad);
          const dirX = Math.cos(mAngle);
          const dirZ = Math.sin(mAngle);
          curX = 1_900 + dirX * targetR;
          curZ = 1_200 + dirZ * targetR;
          normalX = pushOut ? dirX : -dirX;
          normalZ = pushOut ? dirZ : -dirZ;
          collided = true;
          barrierLabelTh = 'เขื่อนริมคลองมารีน่า';
        } else if (!refWater.inWater && (refX !== curX || refZ !== curZ)) {
          // West/North/South straits: safely clamp to previous dry-land bank position with bank normal
          const dx = refX - curX;
          const dz = refZ - curZ;
          const dLen = Math.hypot(dx, dz) || 1;
          curX = refX;
          curZ = refZ;
          normalX = dx / dLen;
          normalZ = dz / dLen;
          collided = true;
          barrierLabelTh = 'แนวเขื่อนกันตลิ่งช่องแคบ';
        }
      }
    }
  }

  return { x: curX, z: curZ, collided, normalX, normalZ, barrierLabelTh };
}

export interface KnockbackStepInput {
  x: number;
  z: number;
  curY: number;
  heading: number;
  vx: number;
  vz: number;
  yawVel: number;
  halfW: number;
  halfL: number;
  dt: number;
  colliders: ReadonlyArray<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
  restitution?: number;
}

export interface KnockbackStepResult {
  x: number;
  z: number;
  heading: number;
  vx: number;
  vz: number;
  yawVel: number;
  collided: boolean;
  normalX: number;
  normalZ: number;
}

/**
 * Unified collision-safe knockback integrator for AI traffic and police vehicles.
 * Enforces roundabout, OBB building (when not on elevated deck), and analytical bridge/waterfront barriers
 * with momentum-preserving elastic wall rebound and zero teleporting.
 */
export function stepKnockbackWithCollisions(input: KnockbackStepInput): KnockbackStepResult {
  const { dt, halfW, halfL, curY, colliders } = input;
  const restitution = input.restitution ?? 0.35;
  const maxStep = Math.min(dt, 0.05);

  let nextX = input.x + input.vx * maxStep;
  let nextZ = input.z + input.vz * maxStep;
  const nextHeading = input.heading + input.yawVel * maxStep;

  let vx = input.vx;
  let vz = input.vz;
  let yawVel = input.yawVel;
  let collided = false;
  let hitNx = 0;
  let hitNz = 0;

  const applyBounce = (nx: number, nz: number) => {
    const vn = vx * nx + vz * nz;
    if (vn < 0) {
      vx -= (1 + restitution) * vn * nx;
      vz -= (1 + restitution) * vn * nz;
      // Tangential friction along wall
      vx *= 0.84;
      vz *= 0.84;
      yawVel *= 0.65;
    }
    collided = true;
    hitNx = nx;
    hitNz = nz;
  };

  // 1. Roundabout central island collision
  const roundRes = resolveRoundaboutCircleCollision(nextX, nextZ, halfW + 0.06);
  if (roundRes.collided) {
    nextX = roundRes.x;
    nextZ = roundRes.z;
    applyBounce(roundRes.normalX, roundRes.normalZ);
  }

  // 2. Building OBB collisions whenever NOT on an elevated deck (preserves highland building collisions!)
  const rqCheck = queryMegaRoadField(nextX, nextZ, curY);
  if (!rqCheck.isElevatedDeck && colliders.length > 0) {
    const obbRes = resolveVehicleObbBuildingCollisions(nextX, nextZ, nextHeading, halfW, halfL, colliders);
    if (obbRes.collided) {
      nextX = obbRes.x;
      nextZ = obbRes.z;
      applyBounce(obbRes.normalX, obbRes.normalZ);
    }
  }

  // 3. Analytical bridge railings, tollway barriers & waterfront bulkheads
  const boundRes = resolveWorldSafetyBoundaries(nextX, nextZ, curY, halfW, input.x, input.z);
  if (boundRes.collided) {
    nextX = boundRes.x;
    nextZ = boundRes.z;
    applyBounce(boundRes.normalX, boundRes.normalZ);
  }

  // 4. World extent hard clamp
  const maxBound = WORLD_HALF_EXTENT_M - 150;
  if (Math.abs(nextX) > maxBound) {
    const sign = nextX > 0 ? 1 : -1;
    nextX = sign * maxBound;
    applyBounce(-sign, 0);
  }
  if (Math.abs(nextZ) > maxBound) {
    const sign = nextZ > 0 ? 1 : -1;
    nextZ = sign * maxBound;
    applyBounce(0, -sign);
  }

  // Natural aerodynamic/tire skid decay
  const drag = Math.exp(-2.8 * maxStep);
  vx *= drag;
  vz *= drag;
  yawVel *= Math.exp(-3.6 * maxStep);

  return {
    x: nextX,
    z: nextZ,
    heading: nextHeading,
    vx,
    vz,
    yawVel,
    collided,
    normalX: hitNx,
    normalZ: hitNz,
  };
}

export function mapMegaLandmarkToCityAction(action: MegaLandmarkDef['action']): CityLandmarkAction {
  switch (action) {
    case 'car_dealership':
      return 'vehicles';
    case 'garage':
      return 'tuning';
    case 'gas_station':
      return 'gas_station';
    case 'food':
      return 'food';
    case 'restaurant':
      return 'restaurant';
    case 'cafe':
      return 'cafe';
    case 'bank':
      return 'bank';
    case 'real_estate':
    case 'home_plot':
      return 'estate';
    case 'stock_exchange':
      return 'trading';
    case 'job_center':
      return 'university';
    case 'hospital':
      return 'hospital';
    case 'airport':
      return 'airport';
    case 'racetrack':
      return 'racetrack';
    case 'casino':
      return 'casino';
    default:
      return 'home';
  }
}

export function getMegaLandmarkIcon(action: MegaLandmarkDef['action']): string {
  switch (action) {
    case 'car_dealership':
      return '🚘';
    case 'garage':
      return '🔧';
    case 'gas_station':
      return '⛽';
    case 'food':
      return '🍜';
    case 'restaurant':
      return '🍽️';
    case 'cafe':
      return '☕';
    case 'bank':
      return '🏦';
    case 'stock_exchange':
      return '📈';
    case 'real_estate':
      return '🏢';
    case 'home_plot':
      return '🏡';
    case 'job_center':
      return '💼';
    case 'hospital':
      return '🏥';
    case 'airport':
      return '✈️';
    case 'racetrack':
      return '🏁';
    case 'casino':
      return '🎰';
    default:
      return '📍';
  }
}

export interface GpsWaypoint {
  x: number;
  z: number;
}

/**
 * Pure road-grid GPS path builder that snaps intermediate turns onto the CBD (200m)
 * or Suburban (240m) avenue grid so minimap & full-map navigation follows real streets
 * instead of cutting diagonally across skyscrapers.
 */
export function buildRoadSnappedGpsPath(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number
): GpsWaypoint[] {
  const dist = Math.hypot(toX - fromX, toZ - fromZ);
  if (!Number.isFinite(dist) || dist < 110) {
    return [
      { x: fromX, z: fromZ },
      { x: toX, z: toZ },
    ];
  }

  const pickGridStep = (wx: number, wz: number): number | null => {
    if (Math.abs(wx) <= CBD_HALF_EXTENT_M && Math.abs(wz) <= CBD_HALF_EXTENT_M) {
      return CBD_BLOCK_SPACING_M;
    }
    if (Math.abs(wx) <= SUBURB_HALF_EXTENT_M && Math.abs(wz) <= SUBURB_HALF_EXTENT_M) {
      return SUBURB_BLOCK_SPACING_M;
    }
    return null;
  };

  const stepStart = pickGridStep(fromX, fromZ);
  const stepEnd = pickGridStep(toX, toZ);
  if (!stepStart && !stepEnd) {
    return [
      { x: fromX, z: fromZ },
      { x: toX, z: toZ },
    ];
  }

  const stepA = stepStart ?? stepEnd ?? CBD_BLOCK_SPACING_M;
  const stepB = stepEnd ?? stepStart ?? CBD_BLOCK_SPACING_M;
  const startRoadX = Math.round(fromX / stepA) * stepA;
  const startRoadZ = Math.round(fromZ / stepA) * stepA;
  const endRoadX = Math.round(toX / stepB) * stepB;
  const endRoadZ = Math.round(toZ / stepB) * stepB;

  const dxCurb = Math.abs(fromX - startRoadX);
  const dzCurb = Math.abs(fromZ - startRoadZ);
  const rawPts: GpsWaypoint[] = [{ x: fromX, z: fromZ }];

  if (dxCurb <= dzCurb) {
    rawPts.push({ x: startRoadX, z: fromZ });
    rawPts.push({ x: startRoadX, z: endRoadZ });
    rawPts.push({ x: endRoadX, z: endRoadZ });
  } else {
    rawPts.push({ x: fromX, z: startRoadZ });
    rawPts.push({ x: endRoadX, z: startRoadZ });
    rawPts.push({ x: endRoadX, z: endRoadZ });
  }
  rawPts.push({ x: toX, z: toZ });

  const deduped: GpsWaypoint[] = [rawPts[0]];
  for (let i = 1; i < rawPts.length; i++) {
    const prev = deduped[deduped.length - 1];
    const cur = rawPts[i];
    if (Math.hypot(cur.x - prev.x, cur.z - prev.z) >= 12 || i === rawPts.length - 1) {
      deduped.push(cur);
    }
  }
  return deduped;
}



