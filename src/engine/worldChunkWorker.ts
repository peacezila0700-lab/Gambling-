import {
  CBD_BLOCK_SPACING_M,
  CBD_HALF_EXTENT_M,
  CHUNK_SIZE_M,
  MEGA_HOME_PLOTS,
  MEGA_LANDMARKS,
  SUBURB_BLOCK_SPACING_M,
  canPlaceRoadsideProp,
  getBaseTerrainHeight,
  getIslandIdAt,
  getMegaBiomeAt,
  hashChunkSeed,
  queryMegaRoadField,
} from './megaWorldCore';
import { getCityDistrictAt } from './cityZoning';

export interface WorkerTreeCandidate {
  lx: number;
  by: number;
  lz: number;
  yaw: number;
  scale: number;
  species: 'oak' | 'ash';
}

export interface WorkerPropCandidate {
  modelKey:
    | 'prop_bench'
    | 'prop_trash_can'
    | 'prop_hydrant'
    | 'prop_barrier'
    | 'prop_thai_street_stall';
  lx: number;
  by: number;
  lz: number;
  yaw: number;
  targetDim: number;
  axis: 'length' | 'height';
}

export interface TerrainWorkerRequest {
  key: string;
  cx: number;
  cz: number;
  terrainSegs: number;
  includeFoliage?: boolean;
  isSoftwareGl?: boolean;
}

export interface TerrainWorkerResponse {
  key: string;
  terrainSegs: number;
  heights: Float32Array;
  colors: Float32Array;
  foliageCandidates?: {
    trees: WorkerTreeCandidate[];
    props: WorkerPropCandidate[];
  };
}

function writeHexToRgb(hex: number, out: Float32Array, idx3: number): void {
  const srgbR = ((hex >> 16) & 255) / 255;
  const srgbG = ((hex >> 8) & 255) / 255;
  const srgbB = (hex & 255) / 255;
  // Convert sRGB hex -> linear color space to match THREE.Color.setHex()!
  out[idx3] = srgbR <= 0.04045 ? srgbR / 12.92 : Math.pow((srgbR + 0.055) / 1.055, 2.4);
  out[idx3 + 1] = srgbG <= 0.04045 ? srgbG / 12.92 : Math.pow((srgbG + 0.055) / 1.055, 2.4);
  out[idx3 + 2] = srgbB <= 0.04045 ? srgbB / 12.92 : Math.pow((srgbB + 0.055) / 1.055, 2.4);
}

export function computeTerrainBuffers(
  cx: number,
  cz: number,
  terrainSegs: number
): { heights: Float32Array; colors: Float32Array } {
  const x0 = cx * CHUNK_SIZE_M;
  const z0 = cz * CHUNK_SIZE_M;
  const cols = terrainSegs + 1;
  const count = cols * cols;
  const heights = new Float32Array(count);
  const colors = new Float32Array(count * 3);

  // Match Three.js PlaneGeometry vertex ordering after rotateX(-PI/2) + translate(SIZE/2, 0, SIZE/2)
  let i = 0;
  for (let iz = 0; iz <= terrainSegs; iz++) {
    const lz = (iz / terrainSegs) * CHUNK_SIZE_M;
    const wz = z0 + lz;
    for (let ix = 0; ix <= terrainSegs; ix++) {
      const lx = (ix / terrainSegs) * CHUNK_SIZE_M;
      const wx = x0 + lx;
      const h = getBaseTerrainHeight(wx, wz);
      heights[i] = h >= 0 ? h + 0.03 : h;

      const b = getMegaBiomeAt(wx, wz).biome;
      const islId = getIslandIdAt(wx, wz);
      let hex = 0x447539;
      if (b === 'river') {
        hex = 0x1f525c;
      } else if (b === 'ocean') {
        hex = 0x1d5466;
      } else if (b === 'beach') {
        hex = 0xf0d69c;
      } else if (islId === 'marina_casino') {
        hex = Math.hypot(wx - 1_900, wz - 1_200) > 480 ? 0xe7cf9e : 0x4f8e46;
      } else if (b === 'cbd') {
        const distProfile = getCityDistrictAt(wx, wz);
        if (distProfile.id === 'touge_vinewood_hills') {
          hex = h > 30 ? 0x4f6d46 : h > 10 ? 0x3b6935 : 0x487a3d;
        } else if (distProfile.id === 'chao_phraya_waterfront') {
          hex = 0x4d7e42;
        } else if (distProfile.id === 'miami_marina_bay') {
          hex = 0xdcc89d;
        } else if (distProfile.id === 'yaowarat_chinatown') {
          hex = 0x9e8371;
        } else if (distProfile.id === 'industrial_port_yard') {
          hex = 0x686e76;
        } else if (distProfile.id === 'thonglor_luxury') {
          hex = 0x7c828d;
        } else {
          hex = islId === 'thonburi_west' ? 0x9b8c7d : 0x8f9299;
        }
      } else if (b === 'highland' && h > 32) {
        hex = 0x52654c;
      } else if (b === 'highland' && h > 10) {
        hex = 0x3a6335;
      } else if (b === 'suburb') {
        hex = 0x4c7c3d;
      }
      writeHexToRgb(hex, colors, i * 3);
      i++;
    }
  }
  return { heights, colors };
}

function isProtectedLandmarkOrHomePure(wx: number, wz: number, extraPad = 4): boolean {
  for (let i = 0; i < MEGA_HOME_PLOTS.length; i++) {
    const hp = MEGA_HOME_PLOTS[i];
    const r = Math.max(hp.plotHalfW, hp.plotHalfD) + extraPad + 12;
    if (Math.hypot(wx - hp.x, wz - hp.z) < r) return true;
  }
  for (let i = 0; i < MEGA_LANDMARKS.length; i++) {
    const lm = MEGA_LANDMARKS[i];
    const isDriveIn =
      lm.action === 'garage' ||
      lm.action === 'car_dealership' ||
      lm.action === 'gas_station' ||
      lm.action === 'bank';
    const r = lm.radius + (isDriveIn ? 14 : 6) + extraPad;
    if (Math.hypot(wx - lm.x, wz - lm.z) < r) return true;
  }
  return false;
}

/**
 * Pure off-main-thread generator for road/terrain/landmark-validated foliage & prop candidates.
 * Final collider overlap filtering runs quickly on the main thread once chunk colliders are built.
 */
export function computeFoliageAndPropCandidates(
  cx: number,
  cz: number,
  isSoftwareGl: boolean
): {
  trees: WorkerTreeCandidate[];
  props: WorkerPropCandidate[];
} {
  const x0 = cx * CHUNK_SIZE_M;
  const z0 = cz * CHUNK_SIZE_M;
  const trees: WorkerTreeCandidate[] = [];
  const props: WorkerPropCandidate[] = [];

  const inCoreCity = Math.abs(cx) <= 2 && Math.abs(cz) <= 2;
  const maxTrees = isSoftwareGl ? 10 : inCoreCity ? 14 : 10;
  const maxProps = isSoftwareGl ? 4 : Math.abs(cx) <= 1 && Math.abs(cz) <= 1 ? 12 : 0;
  const rand = hashChunkSeed(cx + 31, cz - 19, 77);

  if ((cx === 0 || cx === -1) && (cz === 0 || cz === -1)) {
    const heroTrees: Array<{ wx: number; wz: number; species: 'oak' | 'ash'; scale: number }> = [
      { wx: 34, wz: 34, species: 'ash', scale: 1.12 },
      { wx: -34, wz: 34, species: 'ash', scale: 1.08 },
      { wx: 34, wz: -34, species: 'ash', scale: 1.1 },
      { wx: -34, wz: -34, species: 'ash', scale: 1.06 },
      { wx: 18.2, wz: 48, species: 'ash', scale: 1.05 },
      { wx: -18.2, wz: 48, species: 'ash', scale: 1.05 },
      { wx: 18.2, wz: 56, species: 'oak', scale: 1.02 },
      { wx: -18.2, wz: 56, species: 'oak', scale: 1.02 },
      { wx: 18.2, wz: 140, species: 'ash', scale: 1.08 },
      { wx: -18.2, wz: 140, species: 'ash', scale: 1.08 },
      { wx: 18.2, wz: 168, species: 'oak', scale: 1.04 },
      { wx: -18.2, wz: 168, species: 'oak', scale: 1.04 },
    ];
    for (const ht of heroTrees) {
      if (ht.wx < x0 || ht.wx >= x0 + CHUNK_SIZE_M || ht.wz < z0 || ht.wz >= z0 + CHUNK_SIZE_M) continue;
      if (isProtectedLandmarkOrHomePure(ht.wx, ht.wz, 2)) continue;
      const rq = queryMegaRoadField(ht.wx, ht.wz, 0);
      if (rq.onRoad || rq.surfaceType === 'water') continue;
      trees.push({
        lx: ht.wx - x0,
        by: rq.groundY - 0.06,
        lz: ht.wz - z0,
        yaw: rand() * Math.PI * 2,
        scale: ht.scale,
        species: ht.species,
      });
    }

    const heroProps: Array<{
      key: WorkerPropCandidate['modelKey'];
      wx: number;
      wz: number;
      yaw: number;
      dim: number;
      axis: 'length' | 'height';
    }> = [
      { key: 'prop_thai_street_stall', wx: 16.0, wz: 50, yaw: -Math.PI * 0.5, dim: 2.6, axis: 'length' },
      { key: 'prop_thai_street_stall', wx: -16.0, wz: 50, yaw: Math.PI * 0.5, dim: 2.6, axis: 'length' },
      { key: 'prop_thai_street_stall', wx: 30.0, wz: 38, yaw: -Math.PI * 0.75, dim: 2.6, axis: 'length' },
      { key: 'prop_thai_street_stall', wx: -30.0, wz: 38, yaw: Math.PI * 0.75, dim: 2.6, axis: 'length' },
      { key: 'prop_thai_street_stall', wx: 16.0, wz: 140, yaw: -Math.PI * 0.5, dim: 2.6, axis: 'length' },
      { key: 'prop_thai_street_stall', wx: -16.0, wz: 140, yaw: Math.PI * 0.5, dim: 2.6, axis: 'length' },
      { key: 'prop_bench', wx: 15.2, wz: 54, yaw: -Math.PI * 0.5, dim: 1.85, axis: 'length' },
      { key: 'prop_trash_can', wx: -15.2, wz: 54, yaw: Math.PI * 0.5, dim: 0.96, axis: 'height' },
      { key: 'prop_bench', wx: 15.2, wz: 144, yaw: -Math.PI * 0.5, dim: 1.85, axis: 'length' },
      { key: 'prop_trash_can', wx: -15.2, wz: 144, yaw: Math.PI * 0.5, dim: 0.96, axis: 'height' },
      { key: 'prop_hydrant', wx: 15.0, wz: 164, yaw: -Math.PI * 0.5, dim: 0.88, axis: 'height' },
      { key: 'prop_hydrant', wx: -15.0, wz: 164, yaw: Math.PI * 0.5, dim: 0.88, axis: 'height' },
    ];
    for (const hp of heroProps) {
      if (hp.wx < x0 || hp.wx >= x0 + CHUNK_SIZE_M || hp.wz < z0 || hp.wz >= z0 + CHUNK_SIZE_M) continue;
      if (isProtectedLandmarkOrHomePure(hp.wx, hp.wz, 0)) continue;
      const rq = queryMegaRoadField(hp.wx, hp.wz, 0);
      if (rq.onRoad || rq.surfaceType === 'water') continue;
      props.push({
        modelKey: hp.key,
        lx: hp.wx - x0,
        by: rq.groundY,
        lz: hp.wz - z0,
        yaw: hp.yaw,
        targetDim: hp.dim,
        axis: hp.axis,
      });
    }
  }

  // Generate slight oversample of candidates so collider filtering still fills desired density
  const treeCap = maxTrees + 6;
  const step = 48;
  for (let lx = 18; lx <= CHUNK_SIZE_M - 18 && trees.length < treeCap; lx += step) {
    for (let lz = 18; lz <= CHUNK_SIZE_M - 18 && trees.length < treeCap; lz += step) {
      const jitterX = (rand() - 0.5) * 20;
      const jitterZ = (rand() - 0.5) * 20;
      const wx = Math.max(x0 + 8, Math.min(x0 + CHUNK_SIZE_M - 8, x0 + lx + jitterX));
      const wz = Math.max(z0 + 8, Math.min(z0 + CHUNK_SIZE_M - 8, z0 + lz + jitterZ));

      const { biome } = getMegaBiomeAt(wx, wz);
      if (biome === 'ocean' || biome === 'river') continue;
      if (!canPlaceRoadsideProp(wx, wz, 'tree')) continue;
      if (isProtectedLandmarkOrHomePure(wx, wz, 4)) continue;

      const rq = queryMegaRoadField(wx, wz, 0);
      if (rq.surfaceType === 'water' || rq.onRoad || rq.isElevatedDeck || rq.groundY < -0.15) continue;

      trees.push({
        lx: wx - x0,
        by: rq.groundY - 0.06,
        lz: wz - z0,
        yaw: rand() * Math.PI * 2,
        scale: 0.82 + rand() * 0.34,
        species: rand() < 0.52 ? 'oak' : 'ash',
      });
    }
  }

  if (maxProps > 0) {
    const propCap = maxProps + 6;
    const xMid = x0 + CHUNK_SIZE_M * 0.5;
    const zMid = z0 + CHUNK_SIZE_M * 0.5;
    const inCbd = Math.max(Math.abs(xMid), Math.abs(zMid)) < CBD_HALF_EXTENT_M;
    const spacing = inCbd ? CBD_BLOCK_SPACING_M : SUBURB_BLOCK_SPACING_M;
    const minWorldX = x0 + 16;
    const maxWorldX = x0 + CHUNK_SIZE_M - 16;
    const minWorldZ = z0 + 16;
    const maxWorldZ = z0 + CHUNK_SIZE_M - 16;

    const firstRoadX = Math.ceil(minWorldX / spacing) * spacing;
    const firstRoadZ = Math.ceil(minWorldZ / spacing) * spacing;

    for (let rx = firstRoadX; rx <= maxWorldX && props.length < propCap; rx += spacing) {
      const sideOffset = rx === 0 ? 15.2 : 12.9;
      for (let z = minWorldZ + 22; z <= maxWorldZ - 22 && props.length < propCap; z += 54) {
        const side = rand() < 0.5 ? 1 : -1;
        const wx = rx + side * sideOffset;
        const wz = z + (rand() - 0.5) * 8;
        if (!canPlaceRoadsideProp(wx, wz, 'lamp')) continue;
        if (isProtectedLandmarkOrHomePure(wx, wz, 2)) continue;

        const rq = queryMegaRoadField(wx, wz, 0);
        if (rq.surfaceType === 'water' || rq.onRoad || rq.isElevatedDeck || rq.groundY < -0.15) continue;

        const roll = rand();
        const yawFacingRoad = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
        if (roll < 0.42) {
          props.push({
            modelKey: 'prop_bench',
            lx: wx - x0,
            by: rq.groundY,
            lz: wz - z0,
            yaw: yawFacingRoad,
            targetDim: 1.72,
            axis: 'length',
          });
          if (props.length < propCap && rand() < 0.55) {
            const tx = wx;
            const tz = wz + 1.55;
            if (canPlaceRoadsideProp(tx, tz, 'lamp')) {
              const rq2 = queryMegaRoadField(tx, tz, 0);
              if (!rq2.onRoad && rq2.surfaceType !== 'water') {
                props.push({
                  modelKey: 'prop_trash_can',
                  lx: tx - x0,
                  by: rq2.groundY,
                  lz: tz - z0,
                  yaw: yawFacingRoad,
                  targetDim: 0.92,
                  axis: 'height',
                });
              }
            }
          }
        } else if (roll < 0.74) {
          props.push({
            modelKey: 'prop_hydrant',
            lx: wx - x0,
            by: rq.groundY,
            lz: wz - z0,
            yaw: yawFacingRoad,
            targetDim: 0.84,
            axis: 'height',
          });
        } else {
          props.push({
            modelKey: 'prop_barrier',
            lx: wx - x0,
            by: rq.groundY,
            lz: wz - z0,
            yaw: yawFacingRoad + Math.PI * 0.5,
            targetDim: 2.05,
            axis: 'length',
          });
        }
      }
    }

    for (let rz = firstRoadZ; rz <= maxWorldZ && props.length < propCap; rz += spacing) {
      const sideOffset = rz === 0 ? 15.2 : 12.9;
      for (let x = minWorldX + 26; x <= maxWorldX - 26 && props.length < propCap; x += 68) {
        const side = rand() < 0.5 ? 1 : -1;
        const wx = x;
        const wz = rz + side * sideOffset;
        if (!canPlaceRoadsideProp(wx, wz, 'lamp')) continue;

        const rq = queryMegaRoadField(wx, wz, 0);
        if (rq.surfaceType === 'water' || rq.onRoad || rq.isElevatedDeck || rq.groundY < -0.15) continue;

        const yawFacingRoad = side > 0 ? Math.PI : 0;
        const isBench = rand() < 0.55;
        props.push({
          modelKey: isBench ? 'prop_bench' : 'prop_trash_can',
          lx: wx - x0,
          by: rq.groundY,
          lz: wz - z0,
          yaw: yawFacingRoad,
          targetDim: isBench ? 1.72 : 0.92,
          axis: isBench ? 'length' : 'height',
        });
      }
    }
  }

  return { trees, props };
}

interface MinimalWorkerScope {
  postMessage: (message: TerrainWorkerResponse, transfer: Transferable[]) => void;
  onmessage: ((ev: MessageEvent<TerrainWorkerRequest>) => void) | null;
}

const workerScope = typeof self !== 'undefined' ? (self as unknown as MinimalWorkerScope) : null;
if (workerScope && typeof workerScope.postMessage === 'function' && typeof window === 'undefined') {
  workerScope.onmessage = (ev: MessageEvent<TerrainWorkerRequest>) => {
    const req = ev.data;
    if (!req || typeof req.key !== 'string') return;
    const { heights, colors } = computeTerrainBuffers(req.cx, req.cz, req.terrainSegs);
    const resp: TerrainWorkerResponse = {
      key: req.key,
      terrainSegs: req.terrainSegs,
      heights,
      colors,
      foliageCandidates: req.includeFoliage
        ? computeFoliageAndPropCandidates(req.cx, req.cz, Boolean(req.isSoftwareGl))
        : undefined,
    };
    workerScope.postMessage(resp, [heights.buffer, colors.buffer]);
  };
}
