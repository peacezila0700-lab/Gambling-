import { CHUNK_SIZE_M, getBaseTerrainHeight, getIslandIdAt, getMegaBiomeAt } from './megaWorldCore';

export interface TerrainWorkerRequest {
  key: string;
  cx: number;
  cz: number;
  terrainSegs: number;
}

export interface TerrainWorkerResponse {
  key: string;
  terrainSegs: number;
  heights: Float32Array;
  colors: Float32Array;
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
        hex = islId === 'thonburi_west' ? 0x9b8c7d : 0x97928a;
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
    };
    workerScope.postMessage(resp, [heights.buffer, colors.buffer]);
  };
}
