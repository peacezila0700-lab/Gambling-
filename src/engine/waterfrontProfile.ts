/**
 * Pure Waterfront Embankment & Shoreline Profile Builder (Phase C2).
 * Replaces abrupt straight gray slabs entering water with a multi-tiered coastal embankment:
 * battered concrete retaining wall, stepped stone rip-rap boulders, drainage scuppers,
 * timber fender pilings, promenade coping ledge, and maritime bollards.
 */

export interface RipRapBoulderSpec {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  rotY: number;
}

export interface TimberPilingSpec {
  offsetX: number;
  offsetZ: number;
  height: number;
  radius: number;
}

export interface WaterfrontProfile {
  wallWidth: number;
  wallHeight: number;
  wallBatterRad: number;
  scupperOffsetsX: number[];
  boulders: RipRapBoulderSpec[];
  pilings: TimberPilingSpec[];
}

function hash01(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Computes a deterministic multi-tiered shoreline embankment profile for any waterfront road end.
 */
export function buildWaterfrontProfile(
  width: number,
  seed = 1,
  isLaterite = false
): WaterfrontProfile {
  const wallWidth = Math.max(4, width + 3.4);
  const wallHeight = 2.45;
  const wallBatterRad = isLaterite ? 0.28 : 0.16;

  // Recessed drainage scupper positions across wall face
  const scupperCount = Math.max(2, Math.floor(width / 6));
  const scupperOffsetsX: number[] = [];
  for (let i = 0; i < scupperCount; i++) {
    const f = scupperCount === 1 ? 0.5 : i / (scupperCount - 1);
    scupperOffsetsX.push((f - 0.5) * (width - 1.5));
  }

  // Stepped rip-rap armor stones tapering naturally down into the water line
  const boulderCount = Math.max(8, Math.floor(width * 0.95));
  const boulders: RipRapBoulderSpec[] = [];
  for (let i = 0; i < boulderCount; i++) {
    const h1 = hash01(seed * 31 + i * 7.1);
    const h2 = hash01(seed * 53 + i * 11.3);
    const h3 = hash01(seed * 97 + i * 17.9);
    const frac = boulderCount === 1 ? 0.5 : i / (boulderCount - 1);
    const offsetX = (frac - 0.5) * (wallWidth + 1.4) + (h1 - 0.5) * 0.9;
    const tier = i % 2 === 0 ? 0 : 1; // lower submerged apron vs mid waterline stones
    const offsetZ = 0.85 + tier * 0.95 + h2 * 0.65;
    const offsetY = tier === 0 ? -0.58 - h3 * 0.28 : -1.05 - h3 * 0.35;
    boulders.push({
      offsetX,
      offsetY,
      offsetZ,
      scaleX: 0.72 + h1 * 0.68,
      scaleY: 0.45 + h2 * 0.42,
      scaleZ: 0.65 + h3 * 0.55,
      rotY: h1 * Math.PI * 2,
    });
  }

  // Timber fender pilings buffering concrete wall against boats & waves
  const pilingCount = Math.max(3, Math.floor(width / 4.2));
  const pilings: TimberPilingSpec[] = [];
  for (let i = 0; i < pilingCount; i++) {
    const f = pilingCount === 1 ? 0.5 : i / (pilingCount - 1);
    const h = hash01(seed * 19 + i * 23.7);
    pilings.push({
      offsetX: (f - 0.5) * (wallWidth - 1.2),
      offsetZ: 1.05,
      height: 2.3 + h * 0.45,
      radius: 0.14 + h * 0.04,
    });
  }

  return {
    wallWidth,
    wallHeight,
    wallBatterRad,
    scupperOffsetsX,
    boulders,
    pilings,
  };
}
