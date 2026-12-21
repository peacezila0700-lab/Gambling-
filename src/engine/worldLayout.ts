export interface DiagonalBoulevardDef {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
}

export interface Point2D {
  x: number;
  z: number;
}

/** Single Source of Truth for the Bangkok x Miami open-world road, rail, and district geometry. */
export const URBAN_NS_ROADS = [-210, -140, -70, 0, 70, 102] as const;
export const URBAN_EW_ROADS = [-260, -210, -140, -70, 0, 70, 140, 210, 260] as const;

export const URBAN_ROAD_BOUNDS = {
  minX: -219,
  maxX: 112,
  minZ: -269,
  maxZ: 269,
} as const;

export const DIAGONAL_BOULEVARDS: readonly DiagonalBoulevardDef[] = [
  { id: 'diag_nw_suburb', x1: -205, z1: -145, x2: -145, z2: -205, width: 13.5 },
  { id: 'diag_sw_canal', x1: -205, z1: 205, x2: -75, z2: 75, width: 13.5 },
  { id: 'diag_ne_marina', x1: 70, z1: -140, x2: 102, z2: -252, width: 13.0 },
] as const;

export const TOUGE_ROAD_WIDTH = 16.0;
export const TOUGE_SUMMIT_CENTER: Point2D = { x: -392, z: 0 };

/** Winding S-curve mountain pass connecting West Suburbs -> Touge Summit -> Highland Tea Village. */
export const TOUGE_WAYPOINTS: readonly Point2D[] = [
  { x: -210, z: 0 },
  { x: -245, z: -22 },
  { x: -285, z: 26 },
  { x: -328, z: -28 },
  { x: -368, z: 12 },
  { x: -392, z: 0 },
  { x: -432, z: -20 },
  { x: -476, z: 0 },
] as const;

/** Relocated BTS Sukhumvit Skytrain Corridor along X = 70 (deckY=14.5m guarantees >= 7.7m clearance above Expressway deck!). */
export const BTS_CORRIDOR = {
  x: 70,
  deckY: 18.8,
  minZ: -255,
  maxZ: 255,
  pierZs: [-252, -224, -196, -168, -124, -96, -54, -26, 26, 54, 96, 124, 168, 196, 224, 252],
  stations: [
    { id: 'bts_asoke', nameTh: 'BTS อโศก–เอกมัย', z: -105 },
    { id: 'bts_siam', nameTh: 'BTS สยาม–สุขุมวิท', z: 0 },
    { id: 'bts_thonglor', nameTh: 'BTS ทองหล่อ–ริมคลอง', z: 105 },
  ],
} as const;

/**
 * Smooth C1 parabolic vertical-curve ramp easing (EXAT/DOH highway standard):
 * Zero kink at touchdown/crest (dy/dt = 0 at t=0 and t=1) while capping peak slope at ~1.176x average grade (<= 7.7%).
 */
export function computeExpresswayRampY(tRaw: number, deckY: number): number {
  const t = Math.max(0, Math.min(1, tRaw));
  const e = 0.15;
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

/**
 * Elevated East-West Expressway along Z = -140:
 * Connects seamlessly at deck level (y = 6.8m) into EXPRESSWAY_NS_WEST at X = -210,
 * runs elevated across CBD to X = 0, then descends a 105m EXAT-grade East ramp (<= 7.6% max grade)
 * passing smoothly underneath BTS_CORRIDOR (X = 70, deckY = 14.5m -> >12m headroom!).
 */
export const EXPRESSWAY_EW = {
  z: -140,
  minX: -210,
  deckMinX: -210,
  deckMaxX: -55,
  maxX: 105,
  westRampLen: 0,
  eastRampLen: 160,
  deckY: 10.2,
  width: 17,
  pierXs: [-184, -152, -118, -84, -48, -16, 18, 50, 82],
} as const;

/**
 * Elevated North-South Outer Ring Expressway along X = -210 linking Suburbs, Airport, and Racetrack
 * with 165m EXAT-grade smooth North & South ramps (<= 7.3% max grade).
 */
export const EXPRESSWAY_NS_WEST = {
  x: -210,
  minZ: -315,
  deckMinZ: -150,
  deckMaxZ: 150,
  maxZ: 315,
  rampLen: 165,
  deckY: 10.2,
  width: 17,
  pierZs: [-286, -248, -210, -172, -134, -96, -58, -20, 18, 56, 94, 132, 170, 208, 246, 284],
} as const;

/** Sweeping quarter-circle elevated interchange slip-ramp linking EXPRESSWAY_NS_WEST (-210, -108) -> EXPRESSWAY_EW (-178, -140). */
export const EXPRESSWAY_INTERCHANGE_ARC = {
  cx: -178,
  cz: -108,
  radius: 32,
  width: 13.5,
  deckY: 10.2,
  startAngle: Math.PI, // (-210, -108) on NS West deck
  endAngle: Math.PI * 1.5, // (-178, -140) on EW deck
} as const;

export const CANAL_Z = 242;
export const CANAL_BRIDGE_XS = [-210, -140, -70, 0, 70, 102] as const;

export const MAJOR_ZONES = {
  AIRPORT_ZONE: {
    minX: -180,
    maxX: 96,
    minZ: -400,
    maxZ: -275,
    runway: { x1: -165, x2: 75, z: -362, width: 24 },
    terminal: { x: -40, z: -310 },
    atc: { x: 48, z: -318 },
  },
  STADIUM_ZONE: {
    cx: 30,
    cz: 336,
    rx: 46,
    rz: 34,
    minX: -32,
    maxX: 92,
    minZ: 280,
    maxZ: 392,
  },
  RACETRACK_ZONE: {
    minX: -255,
    maxX: -75,
    minZ: 292,
    maxZ: 408,
    width: 15,
    startLine: { x: -155, z: 296 },
    pitEntry: { x: -140, z: 296 },
    waypoints: [
      { x: -155, z: 296 },
      { x: -218, z: 296 },
      { x: -244, z: 320 },
      { x: -242, z: 368 },
      { x: -214, z: 398 },
      { x: -162, z: 398 },
      { x: -135, z: 366 },
      { x: -98, z: 396 },
      { x: -82, z: 364 },
      { x: -82, z: 318 },
      { x: -108, z: 296 },
    ] as readonly Point2D[],
  },
  HIGHLAND_VILLAGE_ZONE: {
    cx: -485,
    cz: 0,
    minX: -528,
    maxX: -445,
    minZ: -70,
    maxZ: 70,
  },
  CANAL_Z,
} as const;

/** Straight road approaches linking urban perimeter avenues directly into Mega-Landmarks. */
export const MEGA_LANDMARK_APPROACHES: readonly DiagonalBoulevardDef[] = [
  { id: 'approach_airport', x1: -40, z1: -260, x2: -40, z2: -298, width: 16 },
  { id: 'approach_stadium', x1: 30, z1: 260, x2: 30, z2: 292, width: 16 },
  { id: 'approach_racetrack', x1: -140, z1: 260, x2: -140, z2: 298, width: 16 },
] as const;

/** Deterministic centripetal-like Catmull-Rom 2D spline sampler shared 1:1 by physics, 3D ribbons, and GPS map. */
export function sampleCatmullRom2D(
  pts: readonly Point2D[],
  closed: boolean,
  subdivisionsPerSegment = 8
): Point2D[] {
  const n = pts.length;
  if (n < 2) return [...pts];
  const out: Point2D[] = [];
  const segCount = closed ? n : n - 1;
  const getPt = (idx: number): Point2D => {
    if (closed) return pts[((idx % n) + n) % n];
    return pts[Math.max(0, Math.min(n - 1, idx))];
  };
  for (let i = 0; i < segCount; i++) {
    const p0 = getPt(i - 1);
    const p1 = getPt(i);
    const p2 = getPt(i + 1);
    const p3 = getPt(i + 2);
    for (let s = 0; s < subdivisionsPerSegment; s++) {
      const t = s / subdivisionsPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const z =
        0.5 *
        (2 * p1.z +
          (-p0.z + p2.z) * t +
          (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 +
          (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
      out.push({ x, z });
    }
  }
  if (!closed) {
    out.push(pts[n - 1]);
  }
  return out;
}

export const TOUGE_CURVE_POINTS: readonly Point2D[] = sampleCatmullRom2D(TOUGE_WAYPOINTS, false, 10);
export const RACETRACK_CURVE_POINTS: readonly Point2D[] = sampleCatmullRom2D(
  MAJOR_ZONES.RACETRACK_ZONE.waypoints,
  true,
  10
);

export function distToSegment2D(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): number {
  const vx = x2 - x1;
  const vz = z2 - z1;
  const wx = px - x1;
  const wz = pz - z1;
  const lenSq = vx * vx + vz * vz;
  if (lenSq <= 0.000001) return Math.hypot(wx, wz);
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
  const projX = x1 + t * vx;
  const projZ = z1 + t * vz;
  return Math.hypot(px - projX, pz - projZ);
}

export function isOnDiagonalRoad(x: number, z: number, margin = 0): boolean {
  for (const d of DIAGONAL_BOULEVARDS) {
    if (distToSegment2D(x, z, d.x1, d.z1, d.x2, d.z2) <= d.width * 0.5 + margin) {
      return true;
    }
  }
  return false;
}

export function isOnTougeRoad(x: number, z: number, margin = 0): boolean {
  const halfW = TOUGE_ROAD_WIDTH * 0.5 + margin;
  for (let i = 0; i < TOUGE_CURVE_POINTS.length - 1; i++) {
    const a = TOUGE_CURVE_POINTS[i];
    const b = TOUGE_CURVE_POINTS[i + 1];
    if (distToSegment2D(x, z, a.x, a.z, b.x, b.z) <= halfW) {
      return true;
    }
  }
  if (Math.hypot(x - TOUGE_SUMMIT_CENTER.x, z - TOUGE_SUMMIT_CENTER.z) <= 22 + margin) {
    return true;
  }
  return false;
}

export function isOnRacetrackRoad(x: number, z: number, margin = 0): boolean {
  const pts = RACETRACK_CURVE_POINTS;
  const halfW = MAJOR_ZONES.RACETRACK_ZONE.width * 0.5 + margin;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    if (distToSegment2D(x, z, a.x, a.z, b.x, b.z) <= halfW) {
      return true;
    }
  }
  return false;
}

export function isOnAirportRunway(x: number, z: number, margin = 0): boolean {
  const rw = MAJOR_ZONES.AIRPORT_ZONE.runway;
  if (distToSegment2D(x, z, rw.x1, rw.z, rw.x2, rw.z) <= rw.width * 0.5 + margin) {
    return true;
  }
  // Taxiway & terminal forecourt tarmac
  if (x >= -90 - margin && x <= 30 + margin && z >= -360 - margin && z <= -324 + margin) {
    return true;
  }
  return false;
}

export function isOnMegaApproachRoad(x: number, z: number, margin = 0): boolean {
  for (const app of MEGA_LANDMARK_APPROACHES) {
    if (distToSegment2D(x, z, app.x1, app.z1, app.x2, app.z2) <= app.width * 0.5 + margin) {
      return true;
    }
  }
  return false;
}

export function isInsideMajorZone(x: number, z: number, pad = 0): boolean {
  const { AIRPORT_ZONE, STADIUM_ZONE, RACETRACK_ZONE, HIGHLAND_VILLAGE_ZONE } = MAJOR_ZONES;
  const boxes = [AIRPORT_ZONE, STADIUM_ZONE, RACETRACK_ZONE, HIGHLAND_VILLAGE_ZONE];
  for (const b of boxes) {
    if (x >= b.minX - pad && x <= b.maxX + pad && z >= b.minZ - pad && z <= b.maxZ + pad) {
      return true;
    }
  }
  if (Math.abs(z - CANAL_Z) <= 13 + pad && x >= -205 - pad && x <= 108 + pad) {
    return true;
  }
  return false;
}
