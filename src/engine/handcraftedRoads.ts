/**
 * Handcrafted Curved Spline Roads & Iconic Bangkok Driving Districts (Phase 2).
 *
 * Pure deterministic math (zero Three.js/DOM deps) shared identically between:
 *  - `megaWorldCore.ts` (`queryMegaRoadField` drivable elevation & surface grip)
 *  - `worldChunkStreamer.ts` (curved ribbon road meshes, guardrails, chevron signs, neon arches)
 *  - `streetMission.ts` (Touge Time Attack & 3D Delivery checkpoints)
 *  - `VectorGPS.tsx` (curved map overlay)
 */

export interface SplineControlPoint {
  x: number;
  y: number;
  z: number;
}

export interface SplineRoadSample {
  x: number;
  y: number;
  z: number;
  tx: number; // unit tangent X
  tz: number; // unit tangent Z
  nx: number; // unit right normal X
  nz: number; // unit right normal Z
  distAlongM: number;
  curvature: number; // approximate signed turn rate (rad/m)
}

export interface HandcraftedSplineRoadDef {
  id:
    | 'chao_phraya_scurve'
    | 'bkk_touge_pass'
    | 'sukhumvit_sweep'
    | 'bkk_outer_ring_curve'
    | 'coastal_bay_highway'
    | 'thonburi_canal_bend'
    | 'sathorn_flyover_curve'
    | 'northern_suburb_loop';
  nameTh: string;
  halfWidth: number;
  gripMult: number;
  guardrails: boolean;
  chevronCorners: boolean;
  isMountainTouge: boolean;
  isElevatedFlyover?: boolean;
  controlPoints: readonly SplineControlPoint[];
  /** Pre-sampled densely for O(n) exact lookup in physics & chunk building */
  samples: readonly SplineRoadSample[];
  totalLengthM: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface IconicDistrictDef {
  id: 'yaowarat_neon' | 'thonglor_strip' | 'touge_summit' | 'chao_phraya_curve' | 'sukhumvit_sweep_entry';
  nameTh: string;
  subtitleTh: string;
  x: number;
  z: number;
  accentHex: string;
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function buildSplineSamples(
  cps: readonly SplineControlPoint[],
  substepsPerSeg: number
): {
  samples: SplineRoadSample[];
  totalLengthM: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
} {
  const rawPts: SplineControlPoint[] = [];
  const n = cps.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = cps[Math.max(0, i - 1)];
    const p1 = cps[i];
    const p2 = cps[i + 1];
    const p3 = cps[Math.min(n - 1, i + 2)];
    const count = i === n - 2 ? substepsPerSeg + 1 : substepsPerSeg;
    for (let s = 0; s < count; s++) {
      const t = s / substepsPerSeg;
      rawPts.push({
        x: catmullRom(p0.x, p1.x, p2.x, p3.x, t),
        y: Math.max(0, catmullRom(p0.y, p1.y, p2.y, p3.y, t)),
        z: catmullRom(p0.z, p1.z, p2.z, p3.z, t),
      });
    }
  }

  let dist = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  const samples: SplineRoadSample[] = [];
  for (let i = 0; i < rawPts.length; i++) {
    const cur = rawPts[i];
    if (i > 0) {
      dist += Math.hypot(cur.x - rawPts[i - 1].x, cur.z - rawPts[i - 1].z);
    }
    const prev = rawPts[Math.max(0, i - 1)];
    const next = rawPts[Math.min(rawPts.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len;
    const tz = dz / len;
    const nx = tz;
    const nz = -tx;

    let curvature = 0;
    if (i > 1 && i < rawPts.length - 2) {
      const a0 = Math.atan2(cur.x - rawPts[i - 2].x, cur.z - rawPts[i - 2].z);
      const a1 = Math.atan2(rawPts[i + 2].x - cur.x, rawPts[i + 2].z - cur.z);
      let da = a1 - a0;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      const segL =
        Math.hypot(cur.x - rawPts[i - 2].x, cur.z - rawPts[i - 2].z) +
        Math.hypot(rawPts[i + 2].x - cur.x, rawPts[i + 2].z - cur.z);
      curvature = segL > 0.5 ? da / segL : 0;
    }

    minX = Math.min(minX, cur.x);
    maxX = Math.max(maxX, cur.x);
    minZ = Math.min(minZ, cur.z);
    maxZ = Math.max(maxZ, cur.z);
    samples.push({ x: cur.x, y: cur.y, z: cur.z, tx, tz, nx, nz, distAlongM: dist, curvature });
  }
  return { samples, totalLengthM: dist, minX, maxX, minZ, maxZ };
}

function makeSplineRoad(
  def: Omit<HandcraftedSplineRoadDef, 'samples' | 'totalLengthM' | 'minX' | 'maxX' | 'minZ' | 'maxZ'>,
  substeps = 14
): HandcraftedSplineRoadDef {
  const built = buildSplineSamples(def.controlPoints, substeps);
  return {
    ...def,
    ...built,
  };
}

export const HANDCRAFTED_SPLINE_ROADS: readonly HandcraftedSplineRoadDef[] = [
  // 1. Chao Phraya Riverside Sweeping S-Curve (replaces X = -400 along z ∈ [-400..400], strictly east of river east bank!)
  makeSplineRoad(
    {
      id: 'chao_phraya_scurve',
      nameTh: 'โค้งเลียบเจ้าพระยา (Riverside S-Curve)',
      halfWidth: 7.4,
      gripMult: 1.04,
      guardrails: true,
      chevronCorners: true,
      isMountainTouge: false,
      controlPoints: [
        { x: -360, y: 0.08, z: 400 },
        { x: -326, y: 0.1, z: 295 },
        { x: -358, y: 0.1, z: 155 },
        { x: -312, y: 0.1, z: 0 },
        { x: -368, y: 0.1, z: -160 },
        { x: -336, y: 0.1, z: -305 },
        { x: -400, y: 0.08, z: -400 },
      ],
    },
    14
  ),
  // 2. Khao Yai / Vinewood Touge Mountain Drift Pass (8-bend climb on sculpted 48m ridge in [-1600..-840]×[-1600..-840])
  makeSplineRoad(
    {
      id: 'bkk_touge_pass',
      nameTh: 'เขาใหญ่ Touge Pass (8 โค้งดริฟต์)',
      halfWidth: 6.8,
      gripMult: 0.96,
      guardrails: true,
      chevronCorners: true,
      isMountainTouge: true,
      controlPoints: [
        { x: -980, y: 0.4, z: -850 },
        { x: -1090, y: 5.2, z: -915 },
        { x: -1210, y: 11.4, z: -880 },
        { x: -1355, y: 18.0, z: -960 },
        { x: -1215, y: 24.8, z: -1065 },
        { x: -1065, y: 31.2, z: -1140 },
        { x: -1220, y: 37.6, z: -1225 },
        { x: -1395, y: 42.8, z: -1195 },
        { x: -1350, y: 46.5, z: -1330 },
        { x: -1210, y: 48.0, z: -1350 },
      ],
    },
    14
  ),
  // 3. Thonglor–Ekkamai Grand Crescent (dedicated [400..800]×[400..800] corridor, zero conflict with Yaowarat/Thonglor/homes)
  makeSplineRoad(
    {
      id: 'sukhumvit_sweep',
      nameTh: 'โค้งสุขุมวิท–ทองหล่อ (Grand Crescent)',
      halfWidth: 7.4,
      gripMult: 1.05,
      guardrails: true,
      chevronCorners: true,
      isMountainTouge: false,
      controlPoints: [
        { x: 400, y: 0.08, z: 400 },
        { x: 565, y: 0.1, z: 445 },
        { x: 715, y: 0.1, z: 535 },
        { x: 755, y: 0.1, z: 660 },
        { x: 645, y: 0.1, z: 765 },
        { x: 400, y: 0.08, z: 800 },
      ],
    },
    14
  ),
  // 4. Asoke–Rama 9 Scenic Curved Parkway (dedicated [800..1200]×[-400..200] corridor)
  makeSplineRoad(
    {
      id: 'bkk_outer_ring_curve',
      nameTh: 'พาร์คเวย์โค้งอโศก–พระราม 9 (Curved Parkway)',
      halfWidth: 7.6,
      gripMult: 1.06,
      guardrails: true,
      chevronCorners: true,
      isMountainTouge: false,
      controlPoints: [
        { x: 800, y: 0.08, z: -400 },
        { x: 985, y: 0.1, z: -355 },
        { x: 1135, y: 0.1, z: -230 },
        { x: 1160, y: 0.1, z: -80 },
        { x: 1060, y: 0.1, z: 95 },
        { x: 800, y: 0.08, z: 200 },
      ],
    },
    14
  ),
  // 5. Miami Bay Waterfront Scenic S-Curve (dedicated [200..1000]×[800..1200] dry coastal corridor)
  makeSplineRoad(
    {
      id: 'coastal_bay_highway',
      nameTh: 'โค้งเลียบหาดไมอามี่เบย์ (Coastal S-Curve)',
      halfWidth: 7.4,
      gripMult: 1.02,
      guardrails: true,
      chevronCorners: true,
      isMountainTouge: false,
      controlPoints: [
        { x: 200, y: 0.1, z: 800 },
        { x: 360, y: 0.12, z: 955 },
        { x: 530, y: 0.12, z: 1085 },
        { x: 725, y: 0.12, z: 935 },
        { x: 890, y: 0.12, z: 1095 },
        { x: 1000, y: 0.1, z: 1200 },
      ],
    },
    14
  ),
  // 6. Thonburi Canal Winding Avenue (west-bank scenic S-curve replacing X=-1200 in z ∈ [-400..400])
  makeSplineRoad(
    {
      id: 'thonburi_canal_bend',
      nameTh: 'โค้งคลองบางหลวงฝั่งธนบุรี (Canal Bend)',
      halfWidth: 7.0,
      gripMult: 1.03,
      guardrails: true,
      chevronCorners: true,
      isMountainTouge: false,
      controlPoints: [
        { x: -1200, y: 0.08, z: 400 },
        { x: -1335, y: 0.1, z: 275 },
        { x: -1285, y: 0.1, z: 110 },
        { x: -1355, y: 0.1, z: -45 },
        { x: -1275, y: 0.1, z: -210 },
        { x: -1330, y: 0.1, z: -320 },
        { x: -1200, y: 0.08, z: -400 },
      ],
    },
    14
  ),
  // 7. Sathorn Elevated Curved Flyover (multi-level CBD overpass climbing 0.1m → 6.8m → 0.1m)
  makeSplineRoad(
    {
      id: 'sathorn_flyover_curve',
      nameTh: 'ทางยกระดับโค้งสาทร (Curved Flyover)',
      halfWidth: 6.8,
      gripMult: 1.04,
      guardrails: true,
      chevronCorners: true,
      isMountainTouge: false,
      isElevatedFlyover: true,
      controlPoints: [
        { x: 0, y: 0.1, z: -400 },
        { x: -95, y: 2.2, z: -455 },
        { x: -215, y: 6.2, z: -525 },
        { x: -275, y: 6.8, z: -625 },
        { x: -210, y: 3.6, z: -730 },
        { x: -115, y: 1.0, z: -755 },
        { x: 0, y: 0.08, z: -765 },
      ],
    },
    14
  ),
  // 8. Northern Suburb Winding Residential Boulevard (x ∈ [-400..400], z ∈ [-2800..-2400])
  makeSplineRoad(
    {
      id: 'northern_suburb_loop',
      nameTh: 'ถนนโค้งหมู่บ้านชานเมืองเหนือ (Suburb Loop)',
      halfWidth: 6.8,
      gripMult: 1.02,
      guardrails: true,
      chevronCorners: false,
      isMountainTouge: false,
      controlPoints: [
        { x: -400, y: 0.08, z: -2400 },
        { x: -240, y: 0.1, z: -2565 },
        { x: -40, y: 0.1, z: -2640 },
        { x: 185, y: 0.1, z: -2535 },
        { x: 340, y: 0.1, z: -2660 },
        { x: 400, y: 0.08, z: -2400 },
      ],
    },
    14
  ),
];

/** Dynamic bounding box encompassing every handcrafted spline road (with padding). */
export const HANDCRAFTED_SPLINE_BOUNDS = HANDCRAFTED_SPLINE_ROADS.reduce(
  (acc, r) => ({
    minX: Math.min(acc.minX, r.minX - 30),
    maxX: Math.max(acc.maxX, r.maxX + 30),
    minZ: Math.min(acc.minZ, r.minZ - 30),
    maxZ: Math.max(acc.maxZ, r.maxZ + 30),
  }),
  { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity }
);

/**
 * Single source of truth: returns true when a redundant straight CBD grid road segment
 * yields cleanly to a dedicated curved spline road corridor or the Touge mountain park.
 */
export function isCbdGridSuppressedAt(axis: 'ns' | 'ew', fixedCoord: number, alongCoord: number): boolean {
  if (axis === 'ns') {
    if (fixedCoord === -400 && alongCoord > -398 && alongCoord < 415) return true;
    if (fixedCoord === 600 && alongCoord > 410 && alongCoord < 790) return true;
    if (fixedCoord === 1000 && alongCoord > -390 && alongCoord < 190) return true;
    if (fixedCoord === -1200 && alongCoord > -390 && alongCoord < 390) return true;
    if (fixedCoord === -200 && alongCoord > -785 && alongCoord < -415) return true;
    if ((fixedCoord === 400 || fixedCoord === 600 || fixedCoord === 800) && alongCoord > 810 && alongCoord < 1190) {
      return true;
    }
    if ((fixedCoord === -1000 || fixedCoord === -1200 || fixedCoord === -1400) && alongCoord > -1590 && alongCoord < -835) {
      return true;
    }
    return false;
  }
  // axis === 'ew'
  if (fixedCoord === 600 && alongCoord > 410 && alongCoord < 790) return true;
  if (fixedCoord === -600 && alongCoord > -385 && alongCoord < -15) return true;
  if ((fixedCoord === -200 || fixedCoord === 0) && alongCoord > 810 && alongCoord < 1190) return true;
  if (fixedCoord === 1000 && alongCoord > 210 && alongCoord < 990) return true;
  if ((fixedCoord === -1000 || fixedCoord === -1200 || fixedCoord === -1400) && alongCoord > -1590 && alongCoord < -835) {
    return true;
  }
  return false;
}

/**
 * Prevents steel Armco guardrails or solid centerlines from barricading road junctions
 * where urban curved spline roads merge into or cross non-suppressed CBD grid avenues.
 */
export function shouldSuppressSplineGuardrailAt(road: HandcraftedSplineRoadDef, sampleIdx: number): boolean {
  if (sampleIdx < 5 || sampleIdx > road.samples.length - 6) return true;
  if (road.isMountainTouge || road.isElevatedFlyover) return false;
  const s = road.samples[sampleIdx];
  const nearestX = Math.round(s.x / 200) * 200;
  const nearestZ = Math.round(s.z / 200) * 200;
  if (
    Math.abs(nearestX) <= 2400 &&
    Math.abs(s.x - nearestX) < 17 &&
    !isCbdGridSuppressedAt('ns', nearestX, s.z)
  ) {
    return true;
  }
  if (
    Math.abs(nearestZ) <= 2400 &&
    Math.abs(s.z - nearestZ) < 17 &&
    !isCbdGridSuppressedAt('ew', nearestZ, s.x)
  ) {
    return true;
  }
  return false;
}

export const ICONIC_DRIVING_DISTRICTS: readonly IconicDistrictDef[] = [
  {
    id: 'yaowarat_neon',
    nameTh: 'เยาวราช Night Street',
    subtitleTh: 'ถนนนีออนไทย-จีน & สตรีทฟู้ดแน่นสไตล์ Kamurocho',
    x: 200,
    z: -100,
    accentHex: '#ef4444',
  },
  {
    id: 'thonglor_strip',
    nameTh: 'ทองหล่อ–เอกมัย Nightlife Strip',
    subtitleTh: 'คาเฟ่ คลับหรู ซุ้มวาเล่ต์ & จุดรวมพลรถซิ่ง',
    x: 200,
    z: 180,
    accentHex: '#a855f7',
  },
  {
    id: 'sukhumvit_sweep_entry',
    nameTh: 'โค้งสุขุมวิท–ทองหล่อ Grand Crescent',
    subtitleTh: 'ทางโค้งใหญ่เชื่อมย่านทองหล่อสู่ชายอ่าวไมอามี่เบย์',
    x: 715,
    z: 535,
    accentHex: '#06b6d4',
  },
  {
    id: 'chao_phraya_curve',
    nameTh: 'โค้งเลียบเจ้าพระยา',
    subtitleTh: 'ทางโค้ง S-Curve รับลมแม่น้ำความเร็วสูง วิวชิงช้าสวรรค์',
    x: -312,
    z: 0,
    accentHex: '#38bdf8',
  },
  {
    id: 'touge_summit',
    nameTh: 'ยอดเขา Touge Pass (BANGKOK)',
    subtitleTh: '8 โค้งหักศอกขึ้นเขา 48m ชมป้าย BANGKOK ยามค่ำคืน',
    x: -1210,
    z: -1350,
    accentHex: '#f59e0b',
  },
];

export interface SplineRoadQueryHit {
  road: HandcraftedSplineRoadDef;
  sample: SplineRoadSample;
  signedEdgeDist: number; // < 0 means inside paved width
  centerDist: number;
  elevationY: number;
}

/**
 * Fast exact closest-point lookup against all handcrafted curved spline roads.
 * Returns null if outside the road's bounding pad.
 */
export function querySplineRoadAt(x: number, z: number, extraPad = 14): SplineRoadQueryHit | null {
  let best: SplineRoadQueryHit | null = null;
  for (let ri = 0; ri < HANDCRAFTED_SPLINE_ROADS.length; ri++) {
    const road = HANDCRAFTED_SPLINE_ROADS[ri];
    const pad = road.halfWidth + extraPad;
    if (x < road.minX - pad || x > road.maxX + pad || z < road.minZ - pad || z > road.maxZ + pad) {
      continue;
    }
    const samples = road.samples;
    let bestD2 = Infinity;
    let bestIdx = -1;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const dx = x - s.x;
      const dz = z - s.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) continue;
    // Refine linearly between bestIdx and closer neighbor for smooth elevation ramps!
    const s = samples[bestIdx];
    const prev = samples[Math.max(0, bestIdx - 1)];
    const next = samples[Math.min(samples.length - 1, bestIdx + 1)];
    const segPick =
      Math.hypot(x - prev.x, z - prev.z) < Math.hypot(x - next.x, z - next.z) ? [prev, s] : [s, next];
    const a = segPick[0];
    const b = segPick[1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / lenSq));
    const px = a.x + dx * t;
    const pz = a.z + dz * t;
    const py = a.y + (b.y - a.y) * t;
    const centerDist = Math.hypot(x - px, z - pz);
    const signedEdgeDist = centerDist - road.halfWidth;
    if (!best || signedEdgeDist < best.signedEdgeDist) {
      best = {
        road,
        sample: {
          x: px,
          y: py,
          z: pz,
          tx: a.tx + (b.tx - a.tx) * t,
          tz: a.tz + (b.tz - a.tz) * t,
          nx: a.nx + (b.nx - a.nx) * t,
          nz: a.nz + (b.nz - a.nz) * t,
          distAlongM: a.distAlongM + (b.distAlongM - a.distAlongM) * t,
          curvature: a.curvature + (b.curvature - a.curvature) * t,
        },
        signedEdgeDist,
        centerDist,
        elevationY: py,
      };
    }
  }
  return best && best.signedEdgeDist <= extraPad ? best : null;
}
