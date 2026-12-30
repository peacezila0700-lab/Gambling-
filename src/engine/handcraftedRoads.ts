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
    | 'coastal_bay_highway';
  nameTh: string;
  halfWidth: number;
  gripMult: number;
  guardrails: boolean;
  chevronCorners: boolean;
  isMountainTouge: boolean;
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
  // 1. Chao Phraya Riverside Sweeping S-Curve Boulevard (west corridor, clear of Victory Monument & tollways)
  makeSplineRoad(
    {
      id: 'chao_phraya_scurve',
      nameTh: 'โค้งเลียบเจ้าพระยา (Riverside S-Curve)',
      halfWidth: 6.8,
      gripMult: 1.04,
      guardrails: true,
      chevronCorners: true,
      isMountainTouge: false,
      controlPoints: [
        { x: -395, y: 0.25, z: 375 },
        { x: -335, y: 0.85, z: 270 },
        { x: -435, y: 1.4, z: 155 },
        { x: -320, y: 1.85, z: 40 },
        { x: -425, y: 1.85, z: -75 },
        { x: -305, y: 1.3, z: -195 },
        { x: -395, y: 0.65, z: -305 },
        { x: -340, y: 0.25, z: -380 },
      ],
    },
    14
  ),
  // 2. Khao Yai / Doi Suthep Touge Mountain Drift Pass (8-bend winding climb in NW sector clear of (-800,-800) tollway!)
  makeSplineRoad(
    {
      id: 'bkk_touge_pass',
      nameTh: 'เขาใหญ่ Touge Pass (8 โค้งดริฟต์)',
      halfWidth: 6.4,
      gripMult: 0.96,
      guardrails: true,
      chevronCorners: true,
      isMountainTouge: true,
      controlPoints: [
        { x: -340, y: 0.4, z: -380 },
        { x: -430, y: 4.5, z: -415 },
        { x: -530, y: 9.8, z: -375 },
        { x: -640, y: 15.6, z: -430 },
        { x: -520, y: 22.0, z: -505 },
        { x: -415, y: 28.5, z: -555 },
        { x: -540, y: 34.8, z: -610 },
        { x: -680, y: 41.2, z: -580 },
        { x: -625, y: 46.0, z: -685 },
        { x: -495, y: 47.0, z: -700 },
      ],
    },
    14
  ),
  // 3. Sukhumvit–Thonglor Sweeping Urban S-Curve (connects directly off South Boulevard!)
  makeSplineRoad(
    {
      id: 'sukhumvit_sweep',
      nameTh: 'โค้งสุขุมวิท–ทองหล่อ (Urban S-Curve)',
      halfWidth: 7.2,
      gripMult: 1.05,
      guardrails: true,
      chevronCorners: true,
      isMountainTouge: false,
      controlPoints: [
        { x: 0, y: 0.16, z: 175 },
        { x: 96, y: 0.18, z: 226 },
        { x: 180, y: 0.2, z: 212 },
        { x: 288, y: 0.2, z: 172 },
        { x: 318, y: 0.22, z: 52 },
        { x: 295, y: 0.22, z: -96 },
        { x: 165, y: 0.18, z: -148 },
        { x: 0, y: 0.16, z: -145 },
      ],
    },
    14
  ),
  // 4. Bangkok Outer Curved Orbital Ring Road
  makeSplineRoad(
    {
      id: 'bkk_outer_ring_curve',
      nameTh: 'วงแหวนโค้งกรุงเทพฯ (Curved Ring)',
      halfWidth: 7.5,
      gripMult: 1.06,
      guardrails: true,
      chevronCorners: true,
      isMountainTouge: false,
      controlPoints: [
        { x: -335, y: 0.2, z: 270 },
        { x: -175, y: 0.2, z: 355 },
        { x: 0, y: 0.2, z: 350 },
        { x: 215, y: 0.2, z: 372 },
        { x: 395, y: 0.2, z: 275 },
        { x: 468, y: 0.2, z: 125 },
        { x: 472, y: 0.2, z: 0 },
        { x: 430, y: 0.2, z: -195 },
        { x: 175, y: 0.2, z: -352 },
        { x: -85, y: 0.2, z: -372 },
        { x: -340, y: 0.2, z: -380 },
      ],
    },
    14
  ),
  // 5. Gulf of Thailand Coastal Scenic Highway S-Curve
  makeSplineRoad(
    {
      id: 'coastal_bay_highway',
      nameTh: 'โค้งเลียบทะเลอ่าวไทย (Coastal S-Curve)',
      halfWidth: 7.0,
      gripMult: 1.02,
      guardrails: true,
      chevronCorners: true,
      isMountainTouge: false,
      controlPoints: [
        { x: -520, y: 0.28, z: 660 },
        { x: -310, y: 0.3, z: 745 },
        { x: -95, y: 0.28, z: 650 },
        { x: 120, y: 0.3, z: 765 },
        { x: 330, y: 0.28, z: 670 },
        { x: 520, y: 0.28, z: 740 },
      ],
    },
    14
  ),
];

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
    nameTh: 'โค้งสุขุมวิท–ทองหล่อ Urban S-Curve',
    subtitleTh: 'ทางโค้งใหญ่เชื่อมตรงจากถนนใต้อนุสาวรีย์ฯ',
    x: 92,
    z: 228,
    accentHex: '#06b6d4',
  },
  {
    id: 'chao_phraya_curve',
    nameTh: 'โค้งเลียบเจ้าพระยา',
    subtitleTh: 'ทางโค้ง S-Curve รับลมแม่น้ำความเร็วสูง',
    x: -365,
    z: 0,
    accentHex: '#38bdf8',
  },
  {
    id: 'touge_summit',
    nameTh: 'ยอดเขา Touge Pass',
    subtitleTh: '8 โค้งหักศอกขึ้นเขา 47m สำหรับดริฟต์ & จับเวลา',
    x: -495,
    z: -700,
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
