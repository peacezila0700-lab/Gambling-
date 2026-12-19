/**
 * Pure Road Geometry & Intersection Curb Fillet Utilities (Phase C1).
 * Keeps `queryMegaRoadField` as the central source of road truth while providing
 * smooth circular/spline corner fillet arcs, suburban sidewalk rules, and signage specs.
 */

export interface Point2D {
  x: number;
  z: number;
}

/**
 * Generates smooth circular corner fillet arc points connecting two perpendicular road curbs.
 * Center sits at `(cornerX + sx * radius, cornerZ + sz * radius)` so endpoints are tangent
 * to both curb lines.
 */
export function generateCurbFilletPoints(
  cornerX: number,
  cornerZ: number,
  sx: 1 | -1,
  sz: 1 | -1,
  radius: number,
  segments = 6
): Point2D[] {
  const r = Math.max(0.5, radius);
  const steps = Math.max(2, segments);
  const cx = cornerX + sx * r;
  const cz = cornerZ + sz * r;
  const pts: Point2D[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = t * (Math.PI * 0.5);
    pts.push({
      x: cx - sx * Math.cos(angle) * r,
      z: cz - sz * Math.sin(angle) * r,
    });
  }
  return pts;
}

/**
 * Evaluates a smooth Catmull-Rom 2D spline sample between `p1` and `p2`.
 */
export function evalCatmullRom2D(
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  p3: Point2D,
  tRaw: number
): Point2D {
  const t = Math.max(0, Math.min(1, tRaw));
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    z:
      0.5 *
      (2 * p1.z +
        (-p0.z + p2.z) * t +
        (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 +
        (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3),
  };
}

export interface RoadSignPlacement {
  x: number;
  z: number;
  yaw: number;
  kind: 'speed_limit' | 'street_name' | 'crosswalk_warn';
  label: string;
}

/**
 * Generates deterministic street-level sign placements around a dry CBD intersection.
 */
export function buildIntersectionSignPlacements(
  ix: number,
  iz: number,
  halfW: number,
  isPrimaryBoulevard: boolean
): RoadSignPlacement[] {
  const offset = halfW + 2.8;
  return [
    {
      x: ix - offset,
      z: iz + offset + 3.2,
      yaw: 0,
      kind: 'speed_limit',
      label: isPrimaryBoulevard ? '60' : '50',
    },
    {
      x: ix + offset + 3.2,
      z: iz - offset,
      yaw: Math.PI * 0.5,
      kind: 'crosswalk_warn',
      label: 'XWALK',
    },
    {
      x: ix - offset,
      z: iz - offset,
      yaw: Math.PI,
      kind: 'street_name',
      label: isPrimaryBoulevard ? 'GRAND BLVD' : 'CITY AVE',
    },
  ];
}
