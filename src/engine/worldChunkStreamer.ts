import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { assetLibrary, ModelKey, normalizeGltfRoot } from './assetLibrary';
import { loadGlbInstancedParts, packGlbPartWorldMatrices, GlbInstancePlacement } from './glbInstancer';
import { WorldInstancePool } from './worldInstancePool';
import { harmonizeStylizedObject } from './stylizedMaterialPass';
import { freezeStaticSubtree, isMobileOrTabletDevice } from './perfUtils';
import { computeTerrainBuffers, type TerrainWorkerResponse } from './worldChunkWorker';
import {
  ARCHIPELAGO_RING_RADIUS_M,
  BTS_SKYTRAIN_CORRIDOR,
  CBD_BLOCK_SPACING_M,
  CBD_HALF_EXTENT_M,
  CHUNK_SIZE_M,
  COASTAL_LOOP_RADIUS_M,
  LATERITE_TRACK_SEGMENTS,
  MEGA_HOME_PLOTS,
  MEGA_LANDMARKS,
  MOTORWAY_REST_STOPS,
  OUTER_RING_MOTORWAY_RADIUS_M,
  SUBURB_BLOCK_SPACING_M,
  SUBURB_HALF_EXTENT_M,
  SUSPENSION_BRIDGES,
  TOLL_PLAZAS,
  TOLLWAY_EW,
  TOLLWAY_INTERCHANGE_LOOPS,
  TOLLWAY_NS,
  TOLLWAY_SIDE_RAMPS,
  TOLLWAY_SIDE_RAMP_CENTER_OFFSET_M,
  VICTORY_ROUNDABOUT_SPEC,
  canPlaceBuildingFootprint,
  canPlaceRoadsideProp,
  computeSmoothRampY,
  getBaseTerrainHeight,
  getChaoPhrayaRiverCenterX,
  getChaoPhrayaRiverHalfWidth,
  getIslandIdAt,
  getMegaBiomeAt,
  getSuspensionBridgeDeckY,
  getTollwayDeckY,
  hashChunkSeed,
  queryArchipelagoWaterChannel,
  queryMegaRoadField,
  worldToChunkCoords,
} from './megaWorldCore';
import { SharedWorldMaterials } from './gtaAtmosphere';
import type { CityBoxCollider } from './cityCollisions';
import { buildMegaLandmarkStructure } from './landmarkStructures';
import {
  buildModularBuildingGroup,
  buildModularBuildingSpec,
  pickArchitecturalArchetype,
} from './modularArchitecture';
import {
  buildIntersectionSignPlacements,
  generateCurbFilletPoints,
} from './roadGeometry';
import { buildWaterfrontProfile } from './waterfrontProfile';
import {
  BtsTrainSimulation,
  BtsTrainSnapshot,
  buildArticulatedBtsTrain,
} from './btsSkytrain';
import { attachRealisticFoliageAndPropsToChunk } from './realisticFoliageAndProps';
import { attachHandcraftedRoadsAndDistrictsToChunk } from './handcraftedRoadMeshes';
import { isCbdGridSuppressedAt, querySplineRoadAt } from './handcraftedRoads';
import { getCityDistrictAt } from './cityZoning';

/**
 * Floating-Origin 400m x 400m Streaming Open-World Chunk Engine.
 * Features crisp non-stretched PBR roads & raised granite sidewalks, zebra crosswalks,
 * 9 distinct world-metropolis architectural archetypes (NY Art Deco, Googleplex Campus,
 * Washington DC Neoclassical Dome, Mahanakhon Pixelated Tower, Central Park Fountain Plaza,
 * Cylindrical Bank HQ, Cantilevered Condo, Bangkok Shophouse Arcades, Parametric Tower),
 * sculpted Victory Monument with sleek white architectural skywalk + boulevard palms/bus shelters,
 * animated 3-car BTS Skytrain, and tight exact-footprint building colliders.
 */

const SHARED_BUILDING_PROXY_GEO = new THREE.BoxGeometry(1, 1, 1);
SHARED_BUILDING_PROXY_GEO.translate(0, 0.5, 0);
SHARED_BUILDING_PROXY_GEO.userData.__sharedInstancedTemplate = true;

interface AnimatedTollGate {
  plazaId: string;
  x: number;
  z: number;
  arms: THREE.Object3D[];
  openRatio: number;
}

interface StreamedChunk {
  key: string;
  cx: number;
  cz: number;
  group: THREE.Group;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  colliders: CityBoxCollider[];
  tollGates: AnimatedTollGate[];
  needsFoliageAttach?: boolean;
  precomputedFoliage?: TerrainWorkerResponse['foliageCandidates'];
}

export interface WorldChunkStreamerController {
  worldRoot: THREE.Group;
  getOrigin: () => { x: number; z: number };
  update: (
    dt: number,
    nowSec: number,
    playerWorldX: number,
    playerWorldZ: number,
    isNight: boolean,
    signalGreenNS: boolean,
    signalYellow: boolean,
    driveMotion?: { fwdX: number; fwdZ: number; speedKmh: number }
  ) => void;
  getActiveColliders: () => CityBoxCollider[];
  getPendingChunkCount: () => number;
  getCachedChunkCount: () => number;
  preloadAround: (worldX: number, worldZ: number) => void;
  getBtsStatus: () => BtsTrainSnapshot;
  boardBts: (playerX: number, playerZ: number) => boolean;
  exitBts: () => { x: number; z: number; stationNameTh: string } | null;
  setBackgroundPaused: (paused: boolean) => void;
  pauseWorkers: () => void;
  syncCameraFrustum: (camera: THREE.Camera) => void;
  getPoolStats: () => { poolCount: number; activeInstances: number; dirtyPools: number };
  dispose: () => void;
}

export type ChunkDetailTier = 'hero_core' | 'mid_ring' | 'backdrop_wilderness';

/**
 * Classifies each 400m streaming chunk into 3 visual/asset budgets:
 * - hero_core (<= 2.6 km): full CC0 GLB buildings, streetscape props, branching ez-trees
 * - mid_ring (2.6..6.5 km): modular buildings & roadside detail
 * - backdrop_wilderness (> 6.5 km): lightweight terrain/road silhouettes without dense prop clutter
 */
export function getChunkDetailTier(cx: number, cz: number): ChunkDetailTier {
  const dist = Math.hypot((cx + 0.5) * CHUNK_SIZE_M, (cz + 0.5) * CHUNK_SIZE_M);
  if (dist <= 2600) return 'hero_core';
  if (dist <= 6500) return 'mid_ring';
  return 'backdrop_wilderness';
}

function scalePlaneUvs(geo: THREE.BufferGeometry, repeatX: number, repeatY: number): void {
  const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * repeatX, uv.getY(i) * repeatY);
  }
  uv.needsUpdate = true;
}

const PALM_TRUNK_HEIGHT = 6.8;
const PALM_TIP_X = Math.sin(Math.PI * 0.85) * 0.28;
const PALM_TIP_Z = Math.sin(Math.PI * 0.5) * 0.10;

function buildCurvedPalmTrunkGeo(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.13, 0.26, PALM_TRUNK_HEIGHT, 6, 4);
  geo.translate(0, PALM_TRUNK_HEIGHT * 0.5, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, y / PALM_TRUNK_HEIGHT));
    // Subtle natural coastal lean + gentle root flare at the very base
    const flare = t < 0.14 ? 1 + (0.14 - t) * 1.45 : 1;
    const curveX = Math.sin(t * Math.PI * 0.85) * 0.28;
    const curveZ = Math.sin(t * Math.PI * 0.5) * 0.10;
    pos.setXYZ(i, x * flare + curveX, y, z * flare + curveZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildCurvedPalmFrondGeo(): THREE.BufferGeometry {
  const length = 3.45;
  const width = 1.52;
  const geo = new THREE.PlaneGeometry(width, length, 2, 4);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) + length * 0.5; // 0 at trunk base (uv.y=0) -> length at tip (uv.y=1)
    const t = y / length;
    // Gentle V-fold along center rachis + natural tropical arching droop
    const vFoldY = -Math.abs(x) * (0.24 + t * 0.16);
    const archY = Math.sin(t * Math.PI * 0.72) * 0.74 - t * t * 1.08 + vFoldY;
    pos.setXYZ(i, x, archY, y);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Organic vertex-displaced tropical foliage shrub geometry (eliminates smooth egg-like spheres). */
function buildOrganicShrubGeo(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.68, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n1 = Math.sin(x * 7.4 + y * 5.2) * Math.cos(z * 6.8 - x * 3.1);
    const n2 = Math.sin(z * 11.2 + x * 9.6 - y * 8.4) * 0.5;
    const disp = 1 + n1 * 0.19 + n2 * 0.11;
    // Gently flatten underside so shrub nestles into soil bed
    const yAdj = y < 0 ? y * 0.58 : y * 0.92;
    pos.setXYZ(i, x * disp, yAdj * disp, z * disp);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createWorldChunkStreamer(
  parentGroup: THREE.Group,
  mats: SharedWorldMaterials,
  isSoftwareGl: boolean,
  onChunkBuilt?: (group: THREE.Group) => void,
  budget?: { activeChunkRadius?: number; maxCachedChunks?: number; isMobile?: boolean }
): WorldChunkStreamerController {
  const disableChunkShadows = isSoftwareGl || Boolean(budget?.isMobile);
  const worldRoot = new THREE.Group();
  worldRoot.matrixAutoUpdate = false;
  worldRoot.updateMatrix();
  parentGroup.add(worldRoot);
  const worldInstancePool = new WorldInstancePool(worldRoot, (mesh) => {
    onChunkBuilt?.(mesh as unknown as THREE.Group);
  });
  const pooledCanopyMat = mats.foliageCanopy.clone();
  pooledCanopyMat.color.setHex(0x3a7a47);
  pooledCanopyMat.needsUpdate = true;

  // Endless sunlit Fresnel Wave Ocean & Chao Phraya Water Plane following player render-origin
  // Subdivided 32x32 mesh prevents 24km-triangle depth-buffer precision bleed on mobile GPUs
  const oceanGeo = new THREE.PlaneGeometry(8_000, 8_000, 32, 32);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMesh = new THREE.Mesh(oceanGeo, mats.oceanMat);
  oceanMesh.position.y = -0.75;
  oceanMesh.receiveShadow = !isSoftwareGl;
  parentGroup.add(oceanMesh);

  // Articulated 3-Car BTS Skytrain with station stops, sliding doors & boarding state along X = 600 viaduct
  const btsOwnedGeos: THREE.BufferGeometry[] = [];
  const btsOwnedMats: THREE.Material[] = [];
  const btsTracker = {
    trackGeo: <T extends THREE.BufferGeometry>(g: T) => {
      btsOwnedGeos.push(g);
      return g;
    },
    trackMat: <T extends THREE.Material>(m: T) => {
      btsOwnedMats.push(m);
      return m;
    },
  };
  const liveBtsStations = [
    { id: 'bts_north', nameTh: 'BTS หมอชิต–อารีย์', z: -480 },
    { id: 'bts_central', nameTh: 'BTS สยาม–อโศก', z: 0 },
    { id: 'bts_south', nameTh: 'BTS ทองหล่อ–เอกมัย', z: 480 },
  ] as const;
  const btsLiveSim = new BtsTrainSimulation({
    direction: 1,
    startZ: -120,
    cruiseSpeed: 28.0,
    stations: liveBtsStations,
    minZ: BTS_SKYTRAIN_CORRIDOR.minZ + 60,
    maxZ: BTS_SKYTRAIN_CORRIDOR.maxZ - 60,
    dwellSec: 4.5,
    seed: 707,
  });
  const btsLiveRig = buildArticulatedBtsTrain(btsTracker, mats.awningMats[1], mats.btsTrainMat);
  btsLiveRig.group.position.set(BTS_SKYTRAIN_CORRIDOR.x, BTS_SKYTRAIN_CORRIDOR.deckY + 0.96, btsLiveSim.z);
  worldRoot.add(btsLiveRig.group);

  // Shared reusable prop geometries — organic vertex-displaced tropical tree canopies (no smooth lollipop spheres!)
  const displaceOrganicCanopy = (geo: THREE.BufferGeometry, amp: number, seedOff: number) => {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const len = Math.hypot(vx, vy, vz) || 1;
      const nx = vx / len;
      const ny = vy / len;
      const nz = vz / len;
      const lobe =
        1 +
        amp *
          (0.55 * Math.sin(nx * 4.2 + nz * 3.1 + seedOff) +
            0.35 * Math.cos(ny * 5.0 - nx * 2.8 + seedOff * 1.4) +
            0.22 * Math.sin(nz * 6.3 + ny * 3.7));
      const flatBottom = ny < -0.25 ? 0.82 : 1.0;
      pos.setXYZ(i, vx * lobe, vy * lobe * flatBottom, vz * lobe);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  };
  const sharedTrunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 3.85, 7);
  sharedTrunkGeo.translate(0, 1.9, 0);
  const sharedCanopyGeoTmp = displaceOrganicCanopy(new THREE.IcosahedronGeometry(2.45, 2), 0.24, 0.7);
  sharedCanopyGeoTmp.scale(1.18, 0.72, 1.08);
  sharedCanopyGeoTmp.translate(0, 4.6, 0);
  const sharedCanopyTopGeoTmp = displaceOrganicCanopy(new THREE.IcosahedronGeometry(1.68, 1), 0.26, 2.3);
  sharedCanopyTopGeoTmp.scale(1.15, 0.74, 1.05);
  sharedCanopyTopGeoTmp.translate(0.55, 5.55, -0.35);

  const sharedPalmTrunkGeo = buildCurvedPalmTrunkGeo();
  const sharedPalmCrownShaftGeo = new THREE.CylinderGeometry(0.15, 0.14, 0.74, 6);
  const sharedPalmCoconutGeo = new THREE.SphereGeometry(0.11, 5, 4);
  const sharedPalmCrownGeo = buildCurvedPalmFrondGeo();

  // Pre-merge 3 coconuts and 12 arching fronds into 2 shared templates so each palm builds 4 meshes instead of 17
  const normalizeForMerge = (src: THREE.BufferGeometry, mat4: THREE.Matrix4): THREE.BufferGeometry => {
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) {
      const pos = g.getAttribute('position');
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
    }
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    }
    g.applyMatrix4(mat4);
    return g;
  };
  const identityMat4 = new THREE.Matrix4();
  const canopyParts = [
    normalizeForMerge(sharedCanopyGeoTmp, identityMat4),
    normalizeForMerge(sharedCanopyTopGeoTmp, identityMat4),
  ];
  const sharedCanopyMergedGeo = mergeGeometries(canopyParts, false) ?? sharedCanopyGeoTmp.clone();
  for (const g of canopyParts) g.dispose();
  sharedCanopyGeoTmp.dispose();
  sharedCanopyTopGeoTmp.dispose();
  sharedCanopyMergedGeo.computeBoundingSphere();
  const palmScratchObj = new THREE.Object3D();
  const palmNutParts: THREE.BufferGeometry[] = [];
  for (let c = 0; c < 3; c++) {
    const cAng = (c / 3) * Math.PI * 2 + 0.4;
    palmScratchObj.position.set(Math.cos(cAng) * 0.16, -0.16, Math.sin(cAng) * 0.16);
    palmScratchObj.rotation.set(0, 0, 0);
    palmScratchObj.scale.setScalar(1);
    palmScratchObj.updateMatrix();
    palmNutParts.push(normalizeForMerge(sharedPalmCoconutGeo, palmScratchObj.matrix));
  }
  const sharedPalmCoconutsMergedGeo = mergeGeometries(palmNutParts, false) ?? sharedPalmCoconutGeo.clone();
  for (const g of palmNutParts) g.dispose();
  sharedPalmCoconutsMergedGeo.computeBoundingSphere();

  const palmFrondParts: THREE.BufferGeometry[] = [];
  for (let f = 0; f < 7; f++) {
    palmScratchObj.position.set(0, 0.04, 0);
    palmScratchObj.rotation.order = 'YXZ';
    palmScratchObj.rotation.set(0.08 + (f % 3) * 0.06, (f / 7) * Math.PI * 2 + (f % 2) * 0.09, 0);
    palmScratchObj.scale.setScalar(0.92 + (f % 3) * 0.07);
    palmScratchObj.updateMatrix();
    palmFrondParts.push(normalizeForMerge(sharedPalmCrownGeo, palmScratchObj.matrix));
  }
  for (let f = 0; f < 5; f++) {
    palmScratchObj.position.set(0, 0.16, 0);
    palmScratchObj.rotation.order = 'YXZ';
    palmScratchObj.rotation.set(-0.34 - (f % 2) * 0.12, ((f + 0.5) / 5) * Math.PI * 2, 0);
    palmScratchObj.scale.setScalar(0.74 + (f % 2) * 0.08);
    palmScratchObj.updateMatrix();
    palmFrondParts.push(normalizeForMerge(sharedPalmCrownGeo, palmScratchObj.matrix));
  }
  const sharedPalmFrondsMergedGeo = mergeGeometries(palmFrondParts, false) ?? sharedPalmCrownGeo.clone();
  for (const g of palmFrondParts) g.dispose();
  sharedPalmFrondsMergedGeo.computeBoundingSphere();

  const sharedPoleGeoTmp = new THREE.CylinderGeometry(0.08, 0.13, 7.6, 6);
  sharedPoleGeoTmp.translate(0, 3.8, 0);
  const sharedLampArmGeoTmp = new THREE.BoxGeometry(2.1, 0.12, 0.12);
  sharedLampArmGeoTmp.translate(1.0, 7.45, 0);
  const lampStructParts = [
    normalizeForMerge(sharedPoleGeoTmp, identityMat4),
    normalizeForMerge(sharedLampArmGeoTmp, identityMat4),
  ];
  const sharedLampStructureGeo = mergeGeometries(lampStructParts, false) ?? sharedPoleGeoTmp.clone();
  for (const g of lampStructParts) g.dispose();
  sharedPoleGeoTmp.dispose();
  sharedLampArmGeoTmp.dispose();
  sharedLampStructureGeo.computeBoundingSphere();
  const sharedBulbGeo = new THREE.BoxGeometry(0.7, 0.16, 0.34);
  sharedBulbGeo.translate(1.85, 7.36, 0);
  const sharedPierGeo = new THREE.BoxGeometry(3.2, 8.2, 3.2);
  const sharedCapGeo = new THREE.BoxGeometry(16.5, 1.2, 3.6);
  const sharedSignalPoleGeo = new THREE.CylinderGeometry(0.12, 0.15, 6.2, 6);
  sharedSignalPoleGeo.translate(0, 3.1, 0);
  const sharedSignalBoxGeo = new THREE.BoxGeometry(0.55, 1.55, 0.52);
  const sharedLensGeo = new THREE.CircleGeometry(0.16, 10);
  const sharedRoadBollardGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.88, 7);
  sharedRoadBollardGeo.translate(0, 0.44, 0);
  const sharedRoadBinGeo = new THREE.CylinderGeometry(0.24, 0.21, 0.86, 8);
  sharedRoadBinGeo.translate(0, 0.43, 0);

  const chunks = new Map<string, StreamedChunk>();
  let activeColliders: CityBoxCollider[] = [];
  let collidersDirty = true;

  const frustumProjMat = new THREE.Matrix4();
  const cameraFrustum = new THREE.Frustum();
  const chunkSphere = new THREE.Sphere();
  const CHUNK_FRUSTUM_RADIUS = CHUNK_SIZE_M * Math.SQRT1_2 + 45;
  let currentPlayerChunkKey = '0,0';

  let originX = 0;
  let originZ = 0;
  let lastAppliedOriginX = 0;
  let lastAppliedOriginZ = 0;
  let lastCenterCx = Number.NaN;
  let lastCenterCz = Number.NaN;

  const isMobileViewport = isMobileOrTabletDevice();
  const activeRadiusChunks =
    budget?.activeChunkRadius ?? (isSoftwareGl || isMobileViewport ? 1 : 2);
  const maxCachedChunks =
    budget?.maxCachedChunks ?? (isSoftwareGl ? 25 : isMobileViewport ? 56 : 112);
  const maxChunksBuiltPerFrame = 1; // Strict 1-chunk/frame streaming eliminates driving hitches
  let framesSinceLastBuild = 10;
  const pendingChunkQueue: Array<{ cx: number; cz: number; key: string }> = [];
  const prewarmChunkQueue: Array<{ cx: number; cz: number; key: string }> = [];
  const chunkLastUsedFrame = new Map<string, number>();
  let streamerFrame = 0;
  let lastPlayerX = 0;
  let lastPlayerZ = 0;
  let hasLastPlayerPos = false;
  let lookaheadVelX = 0;
  let lookaheadVelZ = 0;
  let isBackgroundPaused = false;
  let isDisposed = false;

  const dummy = new THREE.Object3D();

  // Multi-core off-main-thread Web Worker pool for zero-copy terrain heightfield + foliage candidate computation
  const precomputedTerrain = new Map<string, TerrainWorkerResponse>();
  const terrainRequested = new Set<string>();
  const terrainWorkers: Worker[] = [];
  let nextWorkerIdx = 0;
  const desiredWorkerCount = isSoftwareGl ? 0 : isMobileViewport ? 2 : 3;
  const maxPrecomputedCache = isMobileViewport ? 48 : 64;

  function pauseWorkers(): void {
    for (let i = 0; i < terrainWorkers.length; i++) {
      try {
        terrainWorkers[i].terminate();
      } catch {
        // ignore
      }
    }
    terrainWorkers.length = 0;
    terrainRequested.clear();
  }

  function ensureWorkers(): void {
    if (
      isDisposed ||
      isBackgroundPaused ||
      desiredWorkerCount <= 0 ||
      terrainWorkers.length > 0 ||
      typeof window === 'undefined' ||
      typeof Worker === 'undefined'
    ) {
      return;
    }
    for (let i = 0; i < desiredWorkerCount; i++) {
      try {
        const w = new Worker(new URL('./worldChunkWorker.ts', import.meta.url), { type: 'module' });
        w.onmessage = (ev: MessageEvent<TerrainWorkerResponse>) => {
          const data = ev.data;
          if (!data || typeof data.key !== 'string') return;
          terrainRequested.delete(data.key);
          if (chunks.has(data.key)) return;
          precomputedTerrain.set(data.key, data);
          // Bound worker buffer cache strictly while keeping visited areas warm in RAM
          if (precomputedTerrain.size > maxPrecomputedCache) {
            const oldestKey = precomputedTerrain.keys().next().value;
            if (oldestKey) precomputedTerrain.delete(oldestKey);
          }
        };
        w.onerror = () => {
          const idx = terrainWorkers.indexOf(w);
          if (idx >= 0) terrainWorkers.splice(idx, 1);
          try {
            w.terminate();
          } catch {
            // ignore
          }
        };
        terrainWorkers.push(w);
      } catch {
        break;
      }
    }
  }
  ensureWorkers();

  function isChunkHighResTerrain(xMid: number, zMid: number): { nearWaterway: boolean; highRes: boolean; segs: number } {
    const nearWaterway =
      Math.abs(xMid + 530) < 520 ||
      Math.hypot(xMid - 1_900, zMid - 1_200) < 1_050 ||
      Math.abs(xMid + 6_570) < 550 ||
      Math.abs(Math.abs(zMid) - 6_900) < 550 ||
      Math.hypot(xMid - 13_880, zMid - 240) < 620;
    const highRes = nearWaterway || xMid < -6_600;
    return { nearWaterway, highRes, segs: highRes ? 16 : 6 };
  }

  function requestTerrainPrefetch(cx: number, cz: number, key: string): void {
    if (isBackgroundPaused || isDisposed) return;
    ensureWorkers();
    if (terrainWorkers.length === 0 || chunks.has(key) || precomputedTerrain.has(key) || terrainRequested.has(key)) return;
    if (terrainRequested.size >= (isMobileViewport ? 12 : 20)) return;
    const xMid = cx * CHUNK_SIZE_M + CHUNK_SIZE_M * 0.5;
    const zMid = cz * CHUNK_SIZE_M + CHUNK_SIZE_M * 0.5;
    const { segs } = isChunkHighResTerrain(xMid, zMid);
    const tier = getChunkDetailTier(cx, cz);
    const worker = terrainWorkers[nextWorkerIdx % terrainWorkers.length];
    nextWorkerIdx = (nextWorkerIdx + 1) | 0;
    terrainRequested.add(key);
    worker.postMessage({
      key,
      cx,
      cz,
      terrainSegs: segs,
      includeFoliage: tier !== 'backdrop_wilderness',
      isSoftwareGl,
    });
  }

  /**
   * Zero-temp-geometry direct-buffer static mesh batcher.
   * Transforms & merges indexed/non-indexed meshes straight into ONE position/normal/uv Float32Array per bucket,
   * eliminating ~14k toNonIndexed(), ~20k applyMatrix4(), ~25k dispose(), and ~1.1k computeBoundingSphere() calls!
   */
  const markSkipBatch = (obj: THREE.Object3D): void => {
    obj.traverse((ch) => {
      if ((ch as THREE.Mesh).isMesh) {
        ch.userData.skipBatch = true;
      }
    });
  };

  function batchStaticChunkMeshes(
    chunkGroup: THREE.Group,
    trackGeoFn: <T extends THREE.BufferGeometry>(g: T) => T
  ): void {
    chunkGroup.updateMatrixWorld(true);

    interface Bucket {
      mat: THREE.Material;
      castShadow: boolean;
      receiveShadow: boolean;
      renderOrder: number;
      meshes: THREE.Mesh[];
      totalVerts: number;
    }
    const buckets = new Map<string, Bucket>();

    chunkGroup.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj instanceof THREE.InstancedMesh) return;
      if (obj.userData.dynamic || obj.userData.skipBatch) return;
      if (Array.isArray(obj.material)) return;
      const geo = obj.geometry;
      const posAttr = geo?.attributes?.position;
      if (!posAttr) return;
      const vCount = geo.index ? geo.index.count : posAttr.count;
      if (vCount <= 0) return;

      const key = `${obj.material.id}_${obj.castShadow ? 1 : 0}_${obj.receiveShadow ? 1 : 0}_${obj.renderOrder}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          mat: obj.material,
          castShadow: obj.castShadow,
          receiveShadow: obj.receiveShadow,
          renderOrder: obj.renderOrder,
          meshes: [],
          totalVerts: 0,
        };
        buckets.set(key, bucket);
      }
      bucket.meshes.push(obj);
      bucket.totalVerts += vCount;
    });

    const mergedMeshes: THREE.Mesh[] = [];
    const meshesToRemove: THREE.Mesh[] = [];

    for (const bucket of buckets.values()) {
      if (bucket.meshes.length < 2 || bucket.totalVerts <= 0) continue;

      const outPos = new Float32Array(bucket.totalVerts * 3);
      const outNrm = new Float32Array(bucket.totalVerts * 3);
      const outUv = new Float32Array(bucket.totalVerts * 2);

      let vOff = 0;
      let minX = Infinity, minY = Infinity, minZ = Infinity;
      let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

      for (let mi = 0; mi < bucket.meshes.length; mi++) {
        const mesh = bucket.meshes[mi];
        const geo = mesh.geometry;
        const posAttr = geo.attributes.position as THREE.BufferAttribute;
        const nrmAttr = geo.attributes.normal as THREE.BufferAttribute | undefined;
        const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
        const idxAttr = geo.index;

        const m = mesh.matrixWorld.elements;
        const m0 = m[0], m1 = m[1], m2 = m[2];
        const m4 = m[4], m5 = m[5], m6 = m[6];
        const m8 = m[8], m9 = m[9], m10 = m[10];
        const m12 = m[12], m13 = m[13], m14 = m[14];

        // Exact cofactor normal matrix (inverse-transpose upper 3x3 up to sign(det)) handles non-uniform scale & mirrors
        const c00 = m5 * m10 - m6 * m9;
        const c01 = m6 * m8 - m4 * m10;
        const c02 = m4 * m9 - m5 * m8;
        const c10 = m2 * m9 - m1 * m10;
        const c11 = m0 * m10 - m2 * m8;
        const c12 = m1 * m8 - m0 * m9;
        const c20 = m1 * m6 - m2 * m5;
        const c21 = m2 * m4 - m0 * m6;
        const c22 = m0 * m5 - m1 * m4;
        const detSign = m0 * c00 + m4 * c10 + m8 * c20 < 0 ? -1 : 1;
        const n00 = c00 * detSign, n01 = c01 * detSign, n02 = c02 * detSign;
        const n10 = c10 * detSign, n11 = c11 * detSign, n12 = c12 * detSign;
        const n20 = c20 * detSign, n21 = c21 * detSign, n22 = c22 * detSign;

        const pArr = posAttr.array as Float32Array;
        const nArr = nrmAttr ? (nrmAttr.array as Float32Array) : null;
        const uArr = uvAttr ? (uvAttr.array as Float32Array) : null;
        const pStride = posAttr.itemSize;
        const nStride = nrmAttr ? nrmAttr.itemSize : 0;
        const uStride = uvAttr ? uvAttr.itemSize : 0;
        const hasIdx = idxAttr !== null;
        const iArr = hasIdx ? idxAttr.array : null;
        const count = hasIdx ? idxAttr.count : posAttr.count;

        for (let k = 0; k < count; k++) {
          const vi = hasIdx ? (iArr as ArrayLike<number>)[k] : k;
          const pi = vi * pStride;
          const px = pArr[pi];
          const py = pArr[pi + 1];
          const pz = pArr[pi + 2];

          const wx = m0 * px + m4 * py + m8 * pz + m12;
          const wy = m1 * px + m5 * py + m9 * pz + m13;
          const wz = m2 * px + m6 * py + m10 * pz + m14;

          const o3 = vOff * 3;
          outPos[o3] = wx;
          outPos[o3 + 1] = wy;
          outPos[o3 + 2] = wz;

          if (wx < minX) minX = wx;
          if (wx > maxX) maxX = wx;
          if (wy < minY) minY = wy;
          if (wy > maxY) maxY = wy;
          if (wz < minZ) minZ = wz;
          if (wz > maxZ) maxZ = wz;

          if (nArr) {
            const ni = vi * nStride;
            const nx = nArr[ni];
            const ny = nArr[ni + 1];
            const nz = nArr[ni + 2];
            let tnx = n00 * nx + n10 * ny + n20 * nz;
            let tny = n01 * nx + n11 * ny + n21 * nz;
            let tnz = n02 * nx + n12 * ny + n22 * nz;
            const invLen = tnx * tnx + tny * tny + tnz * tnz;
            if (invLen > 1e-10) {
              const s = 1 / Math.sqrt(invLen);
              tnx *= s;
              tny *= s;
              tnz *= s;
            } else {
              tnx = 0;
              tny = 1;
              tnz = 0;
            }
            outNrm[o3] = tnx;
            outNrm[o3 + 1] = tny;
            outNrm[o3 + 2] = tnz;
          } else {
            outNrm[o3] = 0;
            outNrm[o3 + 1] = 1;
            outNrm[o3 + 2] = 0;
          }

          if (uArr) {
            const ui = vi * uStride;
            const o2 = vOff * 2;
            outUv[o2] = uArr[ui];
            outUv[o2 + 1] = uArr[ui + 1];
          }
          vOff++;
        }
        meshesToRemove.push(mesh);
      }

      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
      merged.setAttribute('normal', new THREE.BufferAttribute(outNrm, 3));
      merged.setAttribute('uv', new THREE.BufferAttribute(outUv, 2));
      const cx = (minX + maxX) * 0.5;
      const cy = (minY + maxY) * 0.5;
      const cz = (minZ + maxZ) * 0.5;
      const dx = maxX - cx;
      const dy = maxY - cy;
      const dz = maxZ - cz;
      merged.boundingBox = new THREE.Box3(
        new THREE.Vector3(minX, minY, minZ),
        new THREE.Vector3(maxX, maxY, maxZ)
      );
      merged.boundingSphere = new THREE.Sphere(
        new THREE.Vector3(cx, cy, cz),
        Math.sqrt(dx * dx + dy * dy + dz * dz)
      );

      trackGeoFn(merged);
      const batched = new THREE.Mesh(merged, bucket.mat);
      batched.castShadow = bucket.castShadow;
      batched.receiveShadow = bucket.receiveShadow;
      batched.renderOrder = bucket.renderOrder;
      mergedMeshes.push(batched);
    }

    for (let i = 0; i < meshesToRemove.length; i++) {
      meshesToRemove[i].parent?.remove(meshesToRemove[i]);
    }
    // Prune now-empty static child groups to keep scene graph tiny
    for (let i = chunkGroup.children.length - 1; i >= 0; i--) {
      const child = chunkGroup.children[i];
      if (child instanceof THREE.Group && child.children.length === 0 && !child.userData.dynamic) {
        chunkGroup.remove(child);
      }
    }
    for (let i = 0; i < mergedMeshes.length; i++) {
      chunkGroup.add(mergedMeshes[i]);
    }
  }

  function buildChunk(
    cx: number,
    cz: number,
    key: string,
    deferFoliage = false,
    initialVisible = true
  ): StreamedChunk {
    const group = new THREE.Group();
    const x0 = cx * CHUNK_SIZE_M;
    const z0 = cz * CHUNK_SIZE_M;
    const xMid = x0 + CHUNK_SIZE_M * 0.5;
    const zMid = z0 + CHUNK_SIZE_M * 0.5;
    // Keep group at origin during construction so batchStaticChunkMeshes bakes exact chunk-local coordinates!
    group.position.set(0, 0, 0);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const colliders: CityBoxCollider[] = [];
    const tollGates: AnimatedTollGate[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    const chunkBiome = getMegaBiomeAt(xMid, zMid).biome;
    const detailTier = getChunkDetailTier(cx, cz);

    // Collect Royal Palms and emit as 4 shared-geometry GPU InstancedMeshes (0 duplicate vertex copies per chunk!)
    const palmPlacements: Array<{ lx: number; by: number; lz: number; heightScale: number; yaw: number }> = [];
    const addRoyalPalm = (lx: number, by: number, lz: number, heightScale = 1.0) => {
      const seedAngle = Math.abs(Math.sin((x0 + lx) * 0.17 + (z0 + lz) * 0.31)) * Math.PI * 2;
      palmPlacements.push({ lx, by, lz, heightScale, yaw: seedAngle });
    };

    // Collect GLB buildings per ModelKey so an entire chunk renders as ~20-35 GPU InstancedMesh draw calls instead of 400+ clones!
    const pendingBuildingInstances = new Map<
      ModelKey,
      Array<{
        placement: GlbInstancePlacement;
        placeholder: THREE.Object3D[];
        fitMode: 'unit_box' | 'unit_length';
        heightSpanM: number;
      }>
    >();
    const enqueueBuildingInstance = (
      modelKey: ModelKey,
      placement: GlbInstancePlacement,
      placeholder: THREE.Object3D[],
      fitMode: 'unit_box' | 'unit_length',
      heightSpanM: number
    ) => {
      let arr = pendingBuildingInstances.get(modelKey);
      if (!arr) {
        arr = [];
        pendingBuildingInstances.set(modelKey, arr);
      }
      arr.push({ placement, placeholder, fitMode, heightSpanM });
    };

    // 1. Subdivided Vertex-Colored Terrain Tile (high-res near waterways, Island 4 mountains & Bangsaen cove!)
    const { nearWaterway, segs: terrainSegs } = isChunkHighResTerrain(xMid, zMid);
    let precomputedFoliage: TerrainWorkerResponse['foliageCandidates'] = undefined;

    if (chunkBiome !== 'ocean' || nearWaterway || Math.hypot(xMid, zMid) < 16_500 || Math.hypot(xMid, zMid) > 37_500) {
      const tGeo = trackGeo(new THREE.PlaneGeometry(CHUNK_SIZE_M, CHUNK_SIZE_M, terrainSegs, terrainSegs));
      scalePlaneUvs(tGeo, 10, 10);
      tGeo.rotateX(-Math.PI / 2);
      tGeo.translate(CHUNK_SIZE_M * 0.5, 0, CHUNK_SIZE_M * 0.5);
      const posAttr = tGeo.attributes.position as THREE.BufferAttribute;

      const workerBuf = precomputedTerrain.get(key);
      if (workerBuf && workerBuf.terrainSegs === terrainSegs && workerBuf.heights.length === posAttr.count) {
        precomputedTerrain.delete(key);
        precomputedFoliage = workerBuf.foliageCandidates;
        const hArr = workerBuf.heights;
        for (let i = 0; i < hArr.length; i++) {
          posAttr.setY(i, hArr[i]);
        }
        tGeo.setAttribute('color', new THREE.BufferAttribute(workerBuf.colors, 3));
      } else {
        const synced = computeTerrainBuffers(cx, cz, terrainSegs);
        const hArr = synced.heights;
        for (let i = 0; i < hArr.length; i++) {
          posAttr.setY(i, hArr[i]);
        }
        tGeo.setAttribute('color', new THREE.BufferAttribute(synced.colors, 3));
      }
      tGeo.computeVertexNormals();
      tGeo.computeBoundingSphere();
      const terrainMesh = new THREE.Mesh(tGeo, mats.terrainVertexMat);
      terrainMesh.receiveShadow = true;
      terrainMesh.frustumCulled = true;
      terrainMesh.userData.skipBatch = true;
      group.add(terrainMesh);
    }

    // Helper: add crisp UV-tiled terrain-conforming road strip + optional raised 3D granite sidewalks broken cleanly at cross-streets!
    const addDryRoadSegment = (
      lx1: number,
      lz1: number,
      lx2: number,
      lz2: number,
      width: number,
      yLift: number,
      mat: THREE.Material,
      withDoubleYellow: boolean,
      withDashes: boolean,
      withSidewalks: boolean,
      crossGridSpacing = CBD_BLOCK_SPACING_M,
      crossDefaultHalfW = 10
    ) => {
      const totalDx = lx2 - lx1;
      const totalDz = lz2 - lz1;
      const totalLen = Math.hypot(totalDx, totalDz);
      if (totalLen < 1.5) return;
      const yaw = Math.atan2(totalDx, totalDz);
      const subSegs = Math.max(1, Math.ceil(totalLen / 14));

      const isSidewalkBlockedAt = (wx: number, wz: number): boolean => {
        if (Math.hypot(wx - VICTORY_ROUNDABOUT_SPEC.cx, wz - VICTORY_ROUNDABOUT_SPEC.cz) < VICTORY_ROUNDABOUT_SPEC.outerRadius + 1.5) {
          return true;
        }
        if (querySplineRoadAt(wx, wz, 4.8) !== null) {
          return true;
        }
        const isNS = Math.abs(totalDz) >= Math.abs(totalDx);
        const alongCoord = isNS ? wz : wx;
        const nearestLine = Math.round(alongCoord / crossGridSpacing) * crossGridSpacing;
        const crossHalf = nearestLine === 0 && Math.abs(alongCoord) < CBD_HALF_EXTENT_M + 40 ? 12 : crossDefaultHalfW;
        return Math.abs(alongCoord - nearestLine) < crossHalf + 1.4;
      };

      for (let s = 0; s < subSegs; s++) {
        const f0 = s / subSegs;
        const f1 = (s + 1) / subSegs;
        const sx0 = lx1 + totalDx * f0;
        const sz0 = lz1 + totalDz * f0;
        const sx1 = lx1 + totalDx * f1;
        const sz1 = lz1 + totalDz * f1;
        const len = Math.hypot(sx1 - sx0, sz1 - sz0);
        if (len < 0.8) continue;

        const y0 = Math.max(0.02, getBaseTerrainHeight(x0 + sx0, z0 + sz0));
        const y1 = Math.max(0.02, getBaseTerrainHeight(x0 + sx1, z0 + sz1));
        const midLx = (sx0 + sx1) * 0.5;
        const midLz = (sz0 + sz1) * 0.5;
        const yGroundMid = Math.max(0.02, getBaseTerrainHeight(x0 + midLx, z0 + midLz));
        const linearMidY = (y0 + y1) * 0.5;
        // Lift road slightly above curved terrain crests so hills never poke through asphalt
        const slopeCrownLift = Math.max(0, yGroundMid - linearMidY) + (Math.abs(y1 - y0) > 0.2 ? 0.14 : 0);
        const midY = linearMidY + slopeCrownLift;
        const pitch = Math.atan2(y1 - y0, len);
        const hypLen = Math.hypot(len, y1 - y0) + 0.08;

        const segGroup = new THREE.Group();
        segGroup.rotation.order = 'YXZ';
        segGroup.position.set(midLx, midY, midLz);
        segGroup.rotation.y = yaw;
        segGroup.rotation.x = -pitch;

        const rGeo = trackGeo(new THREE.PlaneGeometry(width, hypLen));
        scalePlaneUvs(rGeo, Math.max(1, width / 9), Math.max(1, hypLen / 9));
        rGeo.rotateX(-Math.PI / 2);
        const road = new THREE.Mesh(rGeo, mat);
        road.position.y = yLift + 0.02;
        road.receiveShadow = true;
        segGroup.add(road);

        if (withSidewalks || withDoubleYellow) {
          const swWidth = 3.2;
          const swSteps = Math.max(2, Math.ceil(len / 3.5));
          let swStart = -1;
          for (let k = 0; k <= swSteps; k++) {
            const kf = k / swSteps;
            const wxSample = x0 + sx0 + (sx1 - sx0) * kf;
            const wzSample = z0 + sz0 + (sz1 - sz0) * kf;
            const clear = k < swSteps && !isSidewalkBlockedAt(wxSample, wzSample);
            if (clear && swStart < 0) {
              swStart = k;
            } else if (!clear && swStart >= 0) {
              const fracStart = swStart / swSteps - 0.5;
              const fracEnd = k / swSteps - 0.5;
              const pieceLen = (fracEnd - fracStart) * hypLen;
              if (pieceLen > 0.8) {
                const centerAlong = ((fracStart + fracEnd) * 0.5) * hypLen;
                if (withSidewalks) {
                  for (const side of [-1, 1] as const) {
                    const offset = side * (width * 0.5 + swWidth * 0.5);
                    const swGeo = trackGeo(new THREE.BoxGeometry(swWidth, 0.22, pieceLen));
                    const sw = new THREE.Mesh(swGeo, mats.curbStone);
                    sw.position.set(offset, 0.11, centerAlong);
                    sw.receiveShadow = true;

                    const swTopGeo = trackGeo(new THREE.PlaneGeometry(swWidth - 0.18, pieceLen));
                    scalePlaneUvs(swTopGeo, Math.max(1, swWidth / 3.2), Math.max(1, pieceLen / 3.2));
                    swTopGeo.rotateX(-Math.PI / 2);
                    const swTop = new THREE.Mesh(swTopGeo, mats.sidewalkConcrete);
                    swTop.position.set(offset, 0.24, centerAlong);
                    swTop.receiveShadow = true;
                    segGroup.add(sw, swTop);
                  }
                }
                // Break double-yellow centerlines cleanly across 4-way intersections (zero yellow X!)
                if (withDoubleYellow) {
                  for (const off of [-0.22, 0.22]) {
                    const lineGeo = trackGeo(new THREE.PlaneGeometry(0.16, pieceLen));
                    lineGeo.rotateX(-Math.PI / 2);
                    const line = new THREE.Mesh(lineGeo, mats.lineYellow);
                    line.position.set(off, yLift + 0.028, centerAlong);
                    segGroup.add(line);
                  }
                }
              }
              swStart = -1;
            }
          }
        }

        if (withDashes && width >= 16) {
          const dashCount = Math.max(1, Math.floor(hypLen / 14));
          const dashGeo = trackGeo(new THREE.PlaneGeometry(0.18, 4.8));
          dashGeo.rotateX(-Math.PI / 2);
          for (let d = 0; d < dashCount; d++) {
            const df = (d + 0.5) / dashCount;
            const wxDash = x0 + sx0 + (sx1 - sx0) * df;
            const wzDash = z0 + sz0 + (sz1 - sz0) * df;
            if (isSidewalkBlockedAt(wxDash, wzDash)) continue;
            const along = (df - 0.5) * hypLen;
            for (const laneOff of [-width * 0.26, width * 0.26]) {
              const dash = new THREE.Mesh(dashGeo, mats.lineWhite);
              dash.position.set(laneOff, yLift + 0.026, along);
              segGroup.add(dash);
            }
          }
        }

        group.add(segGroup);
      }
    };

    const sharedBoulderGeo = trackGeo(new THREE.DodecahedronGeometry(0.85, 0));
    const sharedScupperGeo = trackGeo(new THREE.BoxGeometry(0.55, 0.36, 0.35));
    const sharedBollardGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.2, 0.85, 8));
    const sharedBollardCapGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 8));

    const addWaterfrontBulkheadCap = (lx: number, lz: number, yaw: number, width: number, isLaterite: boolean) => {
      const wx = x0 + lx;
      const wz = z0 + lz;
      const by = Math.max(0, getBaseTerrainHeight(wx, wz));
      const profile = buildWaterfrontProfile(width, Math.round(wx * 0.13 + wz * 0.29), isLaterite);
      const capGroup = new THREE.Group();
      capGroup.position.set(lx, by, lz);
      capGroup.rotation.y = yaw;

      // Battered angled concrete/stone retaining wall (no abrupt vertical slab!)
      const wall = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(profile.wallWidth, profile.wallHeight, 1.85)),
        mats.curbStone
      );
      wall.position.set(0, -0.82, 0.22);
      wall.rotation.x = profile.wallBatterRad;
      wall.receiveShadow = true;

      // Stepped promenade coping ledge & waterside apron
      const curbTop = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(profile.wallWidth + 0.3, 0.28, 2.05)),
        isLaterite ? mats.timberEaves : mats.sidewalkConcrete
      );
      curbTop.position.set(0, 0.26, 0.08);
      curbTop.receiveShadow = true;

      // Recessed drainage scuppers along the embankment face
      for (let i = 0; i < profile.scupperOffsetsX.length; i++) {
        const scupper = new THREE.Mesh(sharedScupperGeo, mats.darkSteel);
        scupper.position.set(profile.scupperOffsetsX[i], -0.22, 1.05);
        capGroup.add(scupper);
      }

      // Natural stepped rip-rap armor boulders tapering down into the water line
      for (let i = 0; i < profile.boulders.length; i++) {
        const b = profile.boulders[i];
        const rock = new THREE.Mesh(sharedBoulderGeo, mats.curbStone);
        rock.position.set(b.offsetX, b.offsetY, b.offsetZ);
        rock.scale.set(b.scaleX, b.scaleY, b.scaleZ);
        rock.rotation.y = b.rotY;
        rock.receiveShadow = true;
        capGroup.add(rock);
      }

      // Timber fender pilings buffering embankment face against waves/boats
      for (let i = 0; i < profile.pilings.length; i++) {
        const pl = profile.pilings[i];
        const pile = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(pl.radius * 0.92, pl.radius, pl.height, 8)),
          mats.timberEaves
        );
        pile.position.set(pl.offsetX, -0.45, pl.offsetZ);
        capGroup.add(pile);
      }

      // Warm maritime bollards + steel waterfront safety guardrail
      const railBeam = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(width + 1.8, 0.14, 0.12)),
        mats.barrierArmMat
      );
      railBeam.position.set(0, 1.05, -0.35);
      const railBeamLow = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(width + 1.8, 0.1, 0.1)),
        mats.steelPole
      );
      railBeamLow.position.set(0, 0.68, -0.35);
      capGroup.add(wall, curbTop, railBeam, railBeamLow);

      const postCount = Math.max(4, Math.floor(width / 3.2));
      const postGeo = trackGeo(new THREE.CylinderGeometry(0.07, 0.08, 0.92, 6));
      for (let p = 0; p <= postCount; p++) {
        const px = -(width * 0.5 + 0.6) + (p / postCount) * (width + 1.2);
        const post = new THREE.Mesh(postGeo, mats.steelPole);
        post.position.set(px, 0.72, -0.35);
        capGroup.add(post);
      }
      for (const side of [-1, 1] as const) {
        const bol = new THREE.Mesh(sharedBollardGeo, mats.darkSteel);
        bol.position.set(side * (profile.wallWidth * 0.5 - 0.6), 0.72, 0.62);
        const cap = new THREE.Mesh(sharedBollardCapGeo, mats.lampBulb);
        cap.position.set(side * (profile.wallWidth * 0.5 - 0.6), 1.18, 0.62);
        capGroup.add(bol, cap);
      }
      group.add(capGroup);
    };

    const addGroundRoadStrip = (
      lx1: number,
      lz1: number,
      lx2: number,
      lz2: number,
      width: number,
      yLift: number,
      mat: THREE.Material,
      withDoubleYellow = true,
      withDashes = true,
      withSidewalks = false,
      crossGridSpacing = CBD_BLOCK_SPACING_M,
      crossDefaultHalfW = 10
    ) => {
      const dx = lx2 - lx1;
      const dz = lz2 - lz1;
      const totalLen = Math.hypot(dx, dz);
      if (totalLen < 1.5) return;
      const yaw = Math.atan2(dx, dz);
      const isLaterite = mat === mats.lateriteGravel;

      const isEwStrip = Math.abs(dx) >= Math.abs(dz);
      const stripFixedCoord = isEwStrip ? z0 + (lz1 + lz2) * 0.5 : x0 + (lx1 + lx2) * 0.5;
      const matchingBridges = SUSPENSION_BRIDGES.filter(
        (br) =>
          br.rampLen > 0 &&
          ((isEwStrip && br.axis === 'ew') || (!isEwStrip && br.axis === 'ns')) &&
          Math.abs(br.fixedCoord - stripFixedCoord) < 5
      );

      const isSupersededBySameCorridorBridge = (wx: number, wz: number): boolean => {
        if (matchingBridges.length === 0) return false;
        const along = isEwStrip ? wx : wz;
        for (let b = 0; b < matchingBridges.length; b++) {
          const br = matchingBridges[b];
          if (along > br.spanStart - br.rampLen + 1.5 && along < br.spanEnd + br.rampLen - 1.5) {
            return true;
          }
        }
        return false;
      };

      const isDryAtT = (t: number): boolean => {
        const wx = x0 + lx1 + dx * t;
        const wz = z0 + lz1 + dz * t;
        if (isSupersededBySameCorridorBridge(wx, wz)) return false;
        if (
          crossGridSpacing === CBD_BLOCK_SPACING_M &&
          Math.abs(wx) <= CBD_HALF_EXTENT_M + 20 &&
          Math.abs(wz) <= CBD_HALF_EXTENT_M + 20 &&
          Math.abs(stripFixedCoord % CBD_BLOCK_SPACING_M) < 4
        ) {
          const snappedFixed = Math.round(stripFixedCoord / CBD_BLOCK_SPACING_M) * CBD_BLOCK_SPACING_M;
          if (isCbdGridSuppressedAt(isEwStrip ? 'ew' : 'ns', snappedFixed, isEwStrip ? wx : wz)) {
            return false;
          }
        }
        return !queryArchipelagoWaterChannel(wx, wz).inWater && getBaseTerrainHeight(wx, wz) > -0.12;
      };

      const isWaterTransitionAt = (lxLocal: number, lzLocal: number): boolean => {
        const wx = x0 + lxLocal;
        const wz = z0 + lzLocal;
        if (isSupersededBySameCorridorBridge(wx, wz)) return false;
        const alongStep = 4.0;
        const dirX = dx / totalLen;
        const dirZ = dz / totalLen;
        return (
          queryArchipelagoWaterChannel(wx + dirX * alongStep, wz + dirZ * alongStep).inWater ||
          queryArchipelagoWaterChannel(wx - dirX * alongStep, wz - dirZ * alongStep).inWater
        );
      };

      const refineShorelineT = (tDry: number, tWet: number): number => {
        let lo = tDry;
        let hi = tWet;
        for (let iter = 0; iter < 6; iter++) {
          const mid = (lo + hi) * 0.5;
          if (isDryAtT(mid)) lo = mid;
          else hi = mid;
        }
        return lo;
      };

      const steps = Math.max(2, Math.ceil(totalLen / 2.5));
      const backoffT = Math.min(0.45, 1.65 / totalLen);
      let segStartStep = -1;
      let startWasBlocked = false;

      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const dry = s < steps && isDryAtT(t);
        if (dry && segStartStep < 0) {
          segStartStep = s;
          startWasBlocked = s > 0 && !isDryAtT((s - 1) / steps);
        } else if (!dry && segStartStep >= 0) {
          let t0 = segStartStep / steps;
          let endWasBlocked = false;
          if (startWasBlocked) {
            const tEdge0 = refineShorelineT(t0, Math.max(0, (segStartStep - 1) / steps));
            const wxEdge0 = x0 + lx1 + dx * tEdge0;
            const wzEdge0 = z0 + lz1 + dz * tEdge0;
            t0 = isSupersededBySameCorridorBridge(wxEdge0, wzEdge0) ? tEdge0 : Math.min(1, tEdge0 + backoffT);
          }
          let t1 = s / steps;
          if (s < steps) {
            endWasBlocked = true;
            const tEdge1 = refineShorelineT(Math.max(0, (s - 1) / steps), t1);
            const wxEdge1 = x0 + lx1 + dx * tEdge1;
            const wzEdge1 = z0 + lz1 + dz * tEdge1;
            t1 = isSupersededBySameCorridorBridge(wxEdge1, wzEdge1) ? tEdge1 : Math.max(t0, tEdge1 - backoffT);
          }
          if (t1 - t0 > 0.002) {
            const sx1 = lx1 + dx * t0;
            const sz1 = lz1 + dz * t0;
            const sx2 = lx1 + dx * t1;
            const sz2 = lz1 + dz * t1;
            addDryRoadSegment(
              sx1,
              sz1,
              sx2,
              sz2,
              width,
              yLift,
              mat,
              withDoubleYellow,
              withDashes,
              withSidewalks,
              crossGridSpacing,
              crossDefaultHalfW
            );
            if (startWasBlocked && isWaterTransitionAt(sx1, sz1)) addWaterfrontBulkheadCap(sx1, sz1, yaw + Math.PI, width, isLaterite);
            if (endWasBlocked && isWaterTransitionAt(sx2, sz2)) addWaterfrontBulkheadCap(sx2, sz2, yaw, width, isLaterite);
          }
          segStartStep = -1;
          startWasBlocked = false;
        }
      }
    };

    // 2. CBD Grid Roads (200m spacing, 20m-24m boulevards + raised 3D granite sidewalks + zebra crosswalks)
    const minWorldX = x0;
    const maxWorldX = x0 + CHUNK_SIZE_M;
    const minWorldZ = z0;
    const maxWorldZ = z0 + CHUNK_SIZE_M;

    if (
      maxWorldX >= -CBD_HALF_EXTENT_M - 20 &&
      minWorldX <= CBD_HALF_EXTENT_M + 20 &&
      maxWorldZ >= -CBD_HALF_EXTENT_M - 20 &&
      minWorldZ <= CBD_HALF_EXTENT_M + 20
    ) {
      const startRx = Math.ceil(Math.max(-CBD_HALF_EXTENT_M, minWorldX) / CBD_BLOCK_SPACING_M) * CBD_BLOCK_SPACING_M;
      for (let rx = startRx; rx <= Math.min(CBD_HALF_EXTENT_M, maxWorldX); rx += CBD_BLOCK_SPACING_M) {
        const w = rx === 0 ? 24 : 20;
        const zStart = Math.max(-CBD_HALF_EXTENT_M - 12, minWorldZ);
        const zEnd = Math.min(CBD_HALF_EXTENT_M + 12, maxWorldZ);
        if (zEnd > zStart) {
          if (rx === 0 && zEnd > -43.5 && zStart < 43.5) {
            if (zStart < -43.5) {
              addGroundRoadStrip(rx - x0, zStart - z0, rx - x0, Math.min(zEnd, -43.5) - z0, w, 0.06, mats.asphaltCity, true, true, true);
            }
            if (zEnd > 43.5) {
              addGroundRoadStrip(rx - x0, Math.max(zStart, 43.5) - z0, rx - x0, zEnd - z0, w, 0.06, mats.asphaltCity, true, true, true);
            }
          } else {
            addGroundRoadStrip(rx - x0, zStart - z0, rx - x0, zEnd - z0, w, 0.06, mats.asphaltCity, true, true, true);
            // Authentic Bangkok concrete utility poles + thin wire accents along secondary shophouse sidewalks
            const poleGeo = trackGeo(new THREE.BoxGeometry(0.24, 9.2, 0.24));
            const crossArmGeo = trackGeo(new THREE.BoxGeometry(1.85, 0.12, 0.12));
            const wireSpan = 42;
            const wireGeo = trackGeo(new THREE.BoxGeometry(0.035, 0.035, wireSpan));
            const side = rx > 0 ? 1 : -1;
            const px = rx + side * (w * 0.5 + 1.55) - x0;
            for (let pz = Math.ceil(zStart / wireSpan) * wireSpan + 16; pz < zEnd - 18; pz += wireSpan) {
              if (queryArchipelagoWaterChannel(rx, pz).inWater) continue;
              if (isCbdGridSuppressedAt('ns', rx, pz) || querySplineRoadAt(rx, pz, 8) !== null) continue;
              const rzLocal = pz - z0;
              const pole = new THREE.Mesh(poleGeo, mats.viaductConcrete);
              pole.position.set(px, 4.6, rzLocal);
              const armTop = new THREE.Mesh(crossArmGeo, mats.darkSteel);
              armTop.position.set(px - side * 0.18, 8.7, rzLocal);
              const armLow = new THREE.Mesh(crossArmGeo, mats.darkSteel);
              armLow.position.set(px - side * 0.12, 7.6, rzLocal);
              group.add(pole, armTop, armLow);
              if (pz + wireSpan < zEnd - 14) {
                for (const wy of [8.62, 7.52] as const) {
                  const wire = new THREE.Mesh(wireGeo, mats.darkSteel);
                  wire.position.set(px - side * 0.28, wy, rzLocal + wireSpan * 0.5);
                  group.add(wire);
                }
              }
            }
          }
        }
      }

      const startRz = Math.ceil(Math.max(-CBD_HALF_EXTENT_M, minWorldZ) / CBD_BLOCK_SPACING_M) * CBD_BLOCK_SPACING_M;
      for (let rz = startRz; rz <= Math.min(CBD_HALF_EXTENT_M, maxWorldZ); rz += CBD_BLOCK_SPACING_M) {
        const w = rz === 0 ? 24 : 20;
        const xStart = Math.max(-CBD_HALF_EXTENT_M - 12, minWorldX);
        const xEnd = Math.min(CBD_HALF_EXTENT_M + 12, maxWorldX);
        if (xEnd > xStart) {
          if (rz === 0 && xEnd > -43.5 && xStart < 43.5) {
            if (xStart < -43.5) {
              addGroundRoadStrip(xStart - x0, rz - z0, Math.min(xEnd, -43.5) - x0, rz - z0, w, 0.088, mats.asphaltCity, true, true, true);
            }
            if (xEnd > 43.5) {
              addGroundRoadStrip(Math.max(xStart, 43.5) - x0, rz - z0, xEnd - x0, rz - z0, w, 0.088, mats.asphaltCity, true, true, true);
            }
          } else {
            addGroundRoadStrip(xStart - x0, rz - z0, xEnd - x0, rz - z0, w, 0.088, mats.asphaltCity, true, true, true);
          }
        }
      }

      // Traffic signals & crisp zebra crosswalks at every dry CBD intersection
      const stripeGeo = trackGeo(new THREE.PlaneGeometry(0.65, 3.4));
      stripeGeo.rotateX(-Math.PI / 2);

      for (let rx = startRx; rx <= Math.min(CBD_HALF_EXTENT_M, maxWorldX); rx += CBD_BLOCK_SPACING_M) {
        for (let rz = startRz; rz <= Math.min(CBD_HALF_EXTENT_M, maxWorldZ); rz += CBD_BLOCK_SPACING_M) {
          if (rx === 0 && rz === 0) continue;
          if (queryArchipelagoWaterChannel(rx, rz).inWater) continue;
          if (
            isCbdGridSuppressedAt('ns', rx, rz) ||
            isCbdGridSuppressedAt('ew', rz, rx) ||
            querySplineRoadAt(rx, rz, 8) !== null
          ) {
            continue;
          }
          // Skip 4-way ground intersection signal & crosswalks if one of the crossing avenues is high overhead on a suspension bridge
          const underSuspendedDeck = SUSPENSION_BRIDGES.some((br) => {
            if (br.rampLen <= 0) return false;
            const lat = br.axis === 'ew' ? Math.abs(rz - br.fixedCoord) : Math.abs(rx - br.fixedCoord);
            if (lat > 6) return false;
            const along = br.axis === 'ew' ? rx : rz;
            const d = getSuspensionBridgeDeckY(br, along);
            return Boolean(d && d.y > 2.0);
          });
          if (underSuspendedDeck) continue;
          const halfW = rx === 0 || rz === 0 ? 12 : 10;
          const ix = rx - x0;
          const iz = rz - z0;

          // Zebra crosswalk stripes on dry legs only
          if (ix >= 18 && ix <= CHUNK_SIZE_M - 18 && iz >= 18 && iz <= CHUNK_SIZE_M - 18) {
            for (const s of [-1, 1]) {
              const nsLegZ = rz + s * (halfW + 2.2);
              const ewLegX = rx + s * (halfW + 2.2);
              const nsDry = !queryArchipelagoWaterChannel(rx, nsLegZ).inWater;
              const ewDry = !queryArchipelagoWaterChannel(ewLegX, rz).inWater;
              for (let k = -3; k <= 3; k++) {
                if (nsDry) {
                  const nsStripe = new THREE.Mesh(stripeGeo, mats.lineWhite);
                  nsStripe.position.set(ix + k * 2.1, 0.112, iz + s * (halfW + 2.2));
                  group.add(nsStripe);
                }
                if (ewDry) {
                  const ewStripe = new THREE.Mesh(stripeGeo, mats.lineWhite);
                  ewStripe.rotation.y = Math.PI / 2;
                  ewStripe.position.set(ix + s * (halfW + 2.2), 0.112, iz + k * 2.1);
                  group.add(ewStripe);
                }
              }
            }
          }

          // Smooth 4-corner curved granite curb fillets (realistic turning radius!)
          if (ix >= 22 && ix <= CHUNK_SIZE_M - 22 && iz >= 22 && iz <= CHUNK_SIZE_M - 22) {
            const filletRadius = 3.2;
            const curbSegGeo = trackGeo(new THREE.BoxGeometry(1.15, 0.22, 0.42));
            for (const sx of [-1, 1] as const) {
              for (const sz of [-1, 1] as const) {
                const cWx = rx + sx * (halfW + 0.8);
                const cWz = rz + sz * (halfW + 0.8);
                if (queryArchipelagoWaterChannel(cWx, cWz).inWater) continue;
                const arcPts = generateCurbFilletPoints(
                  ix + sx * halfW,
                  iz + sz * halfW,
                  sx,
                  sz,
                  filletRadius,
                  4
                );
                for (let ai = 0; ai < arcPts.length - 1; ai++) {
                  const p0 = arcPts[ai];
                  const p1 = arcPts[ai + 1];
                  const mx = (p0.x + p1.x) * 0.5;
                  const mz = (p0.z + p1.z) * 0.5;
                  const curbPiece = new THREE.Mesh(curbSegGeo, mats.curbStone);
                  curbPiece.position.set(mx, 0.11, mz);
                  curbPiece.rotation.y = Math.atan2(-(p1.z - p0.z), p1.x - p0.x);
                  group.add(curbPiece);
                }
              }
            }

            // Road signs (dedicated non-blinking Stop/Speed, Crosswalk Warning & Thai Street Blade textures)
            const signPlacements = buildIntersectionSignPlacements(ix, iz, halfW, rx === 0 || rz === 0);
            const signPostGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 3.1, 6));
            const speedPlateGeo = trackGeo(new THREE.BoxGeometry(0.74, 0.74, 0.05));
            const warnPlateGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.76, 0.05));
            const bladeGeo = trackGeo(new THREE.BoxGeometry(1.6, 0.4, 0.05));
            for (let si = 0; si < signPlacements.length; si++) {
              const sp = signPlacements[si];
              if (queryArchipelagoWaterChannel(x0 + sp.x, z0 + sp.z).inWater) continue;
              const sPost = new THREE.Mesh(signPostGeo, mats.steelPole);
              sPost.position.set(sp.x, 1.55, sp.z);
              group.add(sPost);
              if (sp.kind === 'speed_limit') {
                const disc = new THREE.Mesh(speedPlateGeo, mats.signStopMat);
                disc.position.set(sp.x, 2.85, sp.z);
                disc.rotation.y = sp.yaw;
                group.add(disc);
              } else if (sp.kind === 'crosswalk_warn') {
                const diamond = new THREE.Mesh(warnPlateGeo, mats.signWarnMat);
                diamond.position.set(sp.x, 2.85, sp.z);
                diamond.rotation.y = sp.yaw;
                group.add(diamond);
              } else {
                const blade = new THREE.Mesh(bladeGeo, mats.signStreetMat);
                blade.position.set(sp.x, 3.0, sp.z);
                blade.rotation.y = sp.yaw;
                group.add(blade);
              }
            }
          }

          const cornerLx = ix + halfW + 2.2;
          const cornerLz = iz + halfW + 2.2;
          if (cornerLx >= 4 && cornerLx <= CHUNK_SIZE_M - 4 && cornerLz >= 4 && cornerLz <= CHUNK_SIZE_M - 4) {
            const pole = new THREE.Mesh(sharedSignalPoleGeo, mats.steelPole);
            pole.position.set(cornerLx, 0, cornerLz);
            const box = new THREE.Mesh(sharedSignalBoxGeo, mats.signalHousing);
            box.position.set(cornerLx, 5.4, cornerLz);
            const redL = new THREE.Mesh(sharedLensGeo, mats.signalRed);
            redL.position.set(cornerLx, 5.8, cornerLz + 0.27);
            const yelL = new THREE.Mesh(sharedLensGeo, mats.signalYellow);
            yelL.position.set(cornerLx, 5.4, cornerLz + 0.27);
            const grnL = new THREE.Mesh(sharedLensGeo, mats.signalGreen);
            grnL.position.set(cornerLx, 5.0, cornerLz + 0.27);
            group.add(pole, box, redL, yelL, grnL);
          }
        }
      }
    }

    // 3. Suburban Township Avenues (240m spacing outside CBD up to Outer Ring Motorway)
    const rChunkMin = Math.max(0, Math.hypot(xMid, zMid) - CHUNK_SIZE_M * 0.75);
    const rChunkMax = Math.hypot(xMid, zMid) + CHUNK_SIZE_M * 0.75;
    if (rChunkMax > CBD_HALF_EXTENT_M && rChunkMin < OUTER_RING_MOTORWAY_RADIUS_M - 40) {
      const startSx =
        Math.ceil(Math.max(-SUBURB_HALF_EXTENT_M, minWorldX) / SUBURB_BLOCK_SPACING_M) * SUBURB_BLOCK_SPACING_M;
      for (let sx = startSx; sx <= Math.min(SUBURB_HALF_EXTENT_M, maxWorldX); sx += SUBURB_BLOCK_SPACING_M) {
        if (Math.abs(sx) < CBD_HALF_EXTENT_M && Math.abs(zMid) < CBD_HALF_EXTENT_M) continue;
        addGroundRoadStrip(sx - x0, 0, sx - x0, CHUNK_SIZE_M, 14.4, 0.06, mats.asphaltCity, true, true, true, SUBURB_BLOCK_SPACING_M, 7.2);
      }
      const startSz =
        Math.ceil(Math.max(-SUBURB_HALF_EXTENT_M, minWorldZ) / SUBURB_BLOCK_SPACING_M) * SUBURB_BLOCK_SPACING_M;
      for (let sz = startSz; sz <= Math.min(SUBURB_HALF_EXTENT_M, maxWorldZ); sz += SUBURB_BLOCK_SPACING_M) {
        if (Math.abs(sz) < CBD_HALF_EXTENT_M && Math.abs(xMid) < CBD_HALF_EXTENT_M) continue;
        addGroundRoadStrip(0, sz - z0, CHUNK_SIZE_M, sz - z0, 14.4, 0.088, mats.asphaltCity, true, true, true, SUBURB_BLOCK_SPACING_M, 7.2);
      }
    }

    // 3B. Island 4 (Doi Suthep Highland Township Paved Streets: X in [-9200..-7200], Z in [-1200..800])
    if (maxWorldX >= -9_220 && minWorldX <= -7_180 && maxWorldZ >= -1_220 && minWorldZ <= 820) {
      const s4x = Math.ceil(Math.max(-9_200, minWorldX) / 200) * 200;
      for (let rx = s4x; rx <= Math.min(-7_200, maxWorldX); rx += 200) {
        const zs = Math.max(-1_200, minWorldZ);
        const ze = Math.min(800, maxWorldZ);
        if (ze > zs) addGroundRoadStrip(rx - x0, zs - z0, rx - x0, ze - z0, 16.4, 0.08, mats.asphaltCity, true, false, true, 200, 8.2);
      }
      const s4z = Math.ceil(Math.max(-1_200, minWorldZ) / 200) * 200;
      for (let rz = s4z; rz <= Math.min(800, maxWorldZ); rz += 200) {
        const xs = Math.max(-9_200, minWorldX);
        const xe = Math.min(-7_200, maxWorldX);
        if (xe > xs) addGroundRoadStrip(xs - x0, rz - z0, xe - x0, rz - z0, 16.4, 0.105, mats.asphaltCity, true, false, true, 200, 8.2);
      }
    }

    // 3C. Island 5 (North Airport & South Grand Circuit Paved Avenues: X in [-1400..600], |Z| in [7400..10200])
    if (maxWorldX >= -1_420 && minWorldX <= 620 && (maxWorldZ >= 7_380 && minWorldZ <= 10_220 || maxWorldZ >= -10_220 && minWorldZ <= -7_380)) {
      const zMinBand = zMid < 0 ? -10_200 : 7_400;
      const zMaxBand = zMid < 0 ? -7_400 : 10_200;
      const s5x = Math.ceil(Math.max(-1_400, minWorldX) / 200) * 200;
      for (let rx = s5x; rx <= Math.min(600, maxWorldX); rx += 200) {
        const zs = Math.max(zMinBand, minWorldZ);
        const ze = Math.min(zMaxBand, maxWorldZ);
        if (ze > zs) addGroundRoadStrip(rx - x0, zs - z0, rx - x0, ze - z0, 18, 0.08, mats.asphaltCity, true, true, true, 200, 9.0);
      }
      const s5z = Math.ceil(Math.max(zMinBand, minWorldZ) / 200) * 200;
      for (let rz = s5z; rz <= Math.min(zMaxBand, maxWorldZ); rz += 200) {
        const xs = Math.max(-1_400, minWorldX);
        const xe = Math.min(600, maxWorldX);
        if (xe > xs) addGroundRoadStrip(xs - x0, rz - z0, xe - x0, rz - z0, 18, 0.105, mats.asphaltCity, true, true, true, 200, 9.0);
      }
    }

    // 3D. Compacted Red-Ochre Laterite Dirt & Gravel Roads (ถนนลูกรังในเขตชนบทและเชิงเขา)
    for (const seg of LATERITE_TRACK_SEGMENTS) {
      const sMinX = Math.min(seg.x1, seg.x2) - seg.halfWidth;
      const sMaxX = Math.max(seg.x1, seg.x2) + seg.halfWidth;
      const sMinZ = Math.min(seg.z1, seg.z2) - seg.halfWidth;
      const sMaxZ = Math.max(seg.z1, seg.z2) + seg.halfWidth;
      if (sMaxX < minWorldX || sMinX > maxWorldX || sMaxZ < minWorldZ || sMinZ > maxWorldZ) continue;
      const cx1 = Math.max(minWorldX, Math.min(maxWorldX, seg.x1));
      const cx2 = Math.max(minWorldX, Math.min(maxWorldX, seg.x2));
      const cz1 = Math.max(minWorldZ, Math.min(maxWorldZ, seg.z1));
      const cz2 = Math.max(minWorldZ, Math.min(maxWorldZ, seg.z2));
      addGroundRoadStrip(
        cx1 - x0,
        cz1 - z0,
        cx2 - x0,
        cz2 - z0,
        seg.halfWidth * 2,
        0.055,
        mats.lateriteGravel,
        false,
        false,
        false
      );
    }

    // 4. Cardinal Grand Highways & Ocean Causeway Bridges (smooth per-segment shore ramps + seabed piers + abutments!)
    const buildCardinalCauseway = (axis: 'ns' | 'ew') => {
      const alongMin = axis === 'ns' ? minWorldZ : minWorldX;
      const alongMax = axis === 'ns' ? maxWorldZ : maxWorldX;
      const steps = Math.max(10, Math.ceil((alongMax - alongMin) / 25));
      const stepLen = (alongMax - alongMin) / steps;

      const getCausewayElevation = (wx: number, wz: number): { y: number; elevated: boolean; inWater: boolean } => {
        const r = Math.hypot(wx, wz);
        const groundY = getBaseTerrainHeight(wx, wz);
        const inWater = groundY < -0.15 || queryArchipelagoWaterChannel(wx, wz).inWater;
        // Smooth radial ramp transitioning cleanly between mainland (~13.8-14.4km) and outer island shores (~37.4-38.1km)
        const rampUp = Math.max(0, Math.min(1, (r - 13_650) / 550));
        const rampDown = Math.max(0, Math.min(1, (38_250 - r) / 550));
        const smoothUp = rampUp * rampUp * (3 - 2 * rampUp);
        const smoothDown = rampDown * rampDown * (3 - 2 * rampDown);
        const bridgeFactor = smoothUp * smoothDown;
        if (bridgeFactor <= 0.01 && !inWater) {
          return { y: Math.max(0.09, groundY + 0.09), elevated: false, inWater: false };
        }
        const deckTarget = Math.max(inWater ? 5.2 : 0.09, Math.max(0, groundY) + 0.09, bridgeFactor * 5.2);
        return { y: deckTarget, elevated: deckTarget > groundY + 0.45 || inWater, inWater };
      };

      const matchingCausewayBridges = SUSPENSION_BRIDGES.filter(
        (br) => br.axis === axis && Math.abs(br.fixedCoord) < 5 && br.rampLen > 0
      );

      for (let i = 0; i < steps; i++) {
        const a0 = alongMin + i * stepLen;
        const a1 = a0 + stepLen;
        const am = (a0 + a1) * 0.5;
        if (Math.abs(am) <= CBD_HALF_EXTENT_M - 100 || Math.abs(am) > ARCHIPELAGO_RING_RADIUS_M + 200) continue;
        // Skip causeway decks inside explicit suspension bridges so zero conflicting double-decks render!
        if (
          matchingCausewayBridges.some(
            (br) => am > br.spanStart - br.rampLen + 2 && am < br.spanEnd + br.rampLen - 2
          )
        ) {
          continue;
        }

        const wx0 = axis === 'ns' ? 0 : a0;
        const wz0 = axis === 'ns' ? a0 : 0;
        const wx1 = axis === 'ns' ? 0 : a1;
        const wz1 = axis === 'ns' ? a1 : 0;
        const wxM = axis === 'ns' ? 0 : am;
        const wzM = axis === 'ns' ? am : 0;

        const e0 = getCausewayElevation(wx0, wz0);
        const e1 = getCausewayElevation(wx1, wz1);
        const ym = (e0.y + e1.y) * 0.5;
        const pitch = Math.atan2(e1.y - e0.y, stepLen);
        const hypLen = Math.hypot(stepLen, e1.y - e0.y) + 0.08;

        const segGroup = new THREE.Group();
        segGroup.rotation.order = 'YXZ';
        segGroup.position.set(wxM - x0, ym, wzM - z0);
        if (axis === 'ew') segGroup.rotation.y = Math.PI / 2;
        segGroup.rotation.x = -pitch;

        const topGeo = trackGeo(new THREE.PlaneGeometry(23.6, hypLen));
        scalePlaneUvs(topGeo, 23.6 / 9, hypLen / 9);
        topGeo.rotateX(-Math.PI / 2);
        const top = new THREE.Mesh(topGeo, mats.asphaltHighway);
        top.position.y = 0.04;
        top.receiveShadow = true;
        segGroup.add(top);

        if (e0.elevated || e1.elevated) {
          const deckGeo = trackGeo(new THREE.BoxGeometry(25.2, 1.35, hypLen));
          const deck = new THREE.Mesh(deckGeo, mats.viaductConcrete);
          deck.position.y = -0.7;
          segGroup.add(deck);
          for (const side of [-12.1, 12.1]) {
            const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 1.15, hypLen)), mats.jerseyBarrier);
            rail.position.set(side, 0.56, 0);
            segGroup.add(rail);
          }

          // Grounded support every ~50m: solid concrete abutment embankment when low on land, seabed-anchored twin piers + pile caps in water/high spans!
          const gMid = getBaseTerrainHeight(wxM, wzM);
          if (e0.inWater || e1.inWater || ym - gMid >= 3.2) {
            if (Math.floor(a0 / 50) !== Math.floor(a1 / 50)) {
              const baseAnchorY = Math.min(gMid - 0.8, -3.8);
              const pierH = Math.max(1.8, ym - 0.65 - baseAnchorY);
              const pierGeo = trackGeo(new THREE.CylinderGeometry(1.1, 1.45, pierH, 8));
              const footGeo = trackGeo(new THREE.BoxGeometry(4.2, 1.2, 4.2));
              const capGeo = trackGeo(new THREE.BoxGeometry(23.8, 1.25, 2.8));
              for (const s of [-7.2, 7.2]) {
                const px = (axis === 'ns' ? s : am) - x0;
                const pz = (axis === 'ns' ? am : s) - z0;
                const col = new THREE.Mesh(pierGeo, mats.viaductConcrete);
                col.position.set(px, baseAnchorY + pierH * 0.5, pz);
                const foot = new THREE.Mesh(footGeo, mats.curbStone);
                foot.position.set(px, Math.max(baseAnchorY + 0.6, -1.2), pz);
                group.add(col, foot);
              }
              const cap = new THREE.Mesh(capGeo, mats.viaductConcrete);
              cap.position.set(wxM - x0, ym - 1.25, wzM - z0);
              if (axis === 'ew') cap.rotation.y = Math.PI / 2;
              group.add(cap);
            }
          } else if (ym > gMid + 0.4) {
            // Solid poured-concrete embankment fill directly beneath low shore approach ramps (zero gap!)
            const wallH = Math.max(0.8, ym - 0.6 - (gMid - 0.5));
            const embGeo = trackGeo(new THREE.BoxGeometry(24.6, wallH, hypLen + 0.1));
            const emb = new THREE.Mesh(embGeo, mats.curbStone);
            emb.position.y = -0.6 - wallH * 0.5;
            segGroup.add(emb);
          }
        }
        group.add(segGroup);
      }
    };

    if (
      minWorldX <= 20 &&
      maxWorldX >= -20 &&
      Math.abs(zMid) > CBD_HALF_EXTENT_M - 100 &&
      Math.abs(zMid) <= ARCHIPELAGO_RING_RADIUS_M + 200
    ) {
      buildCardinalCauseway('ns');
    }
    if (
      minWorldZ <= 20 &&
      maxWorldZ >= -20 &&
      Math.abs(xMid) > CBD_HALF_EXTENT_M - 100 &&
      Math.abs(xMid) <= ARCHIPELAGO_RING_RADIUS_M + 200
    ) {
      buildCardinalCauseway('ew');
    }

    // 5. Curved Orbital Rings (smooth shore ramps + seabed-anchored piers + pile caps on ALL water/elevated arcs!)
    const addRingArcIfIntersecting = (ringR: number, width: number, elevatedY: number | null, hasMedian: boolean) => {
      if (rChunkMax < ringR - 60 || rChunkMin > ringR + 60) return;
      const centerAngle = Math.atan2(zMid, xMid);
      const halfSpanRad = (CHUNK_SIZE_M * 0.95) / ringR;
      const steps = 10;
      const sampleRingY = (wx: number, wz: number): { yPos: number; elevated: boolean; inWater: boolean; groundY: number } => {
        const gY = getBaseTerrainHeight(wx, wz);
        const wInfo = queryArchipelagoWaterChannel(wx, wz);
        const inW = wInfo.inWater || gY < -0.18;
        if (elevatedY !== null) {
          // Smooth drop down to outer islands at cardinal tips if land sits high
          return { yPos: Math.max(elevatedY, gY + 0.14), elevated: elevatedY > gY + 0.45 || inW, inWater: inW, groundY: gY };
        }
        if (inW) {
          return { yPos: 5.8, elevated: true, inWater: true, groundY: gY };
        }
        // Check adjacent points along tangent for smooth ramp transition before hitting water
        const ang = Math.atan2(wz, wx);
        let maxAdjFactor = 0;
        for (const dDist of [-180, -110, -55, 55, 110, 180]) {
          const da = dDist / ringR;
          const ax = Math.cos(ang + da) * ringR;
          const az = Math.sin(ang + da) * ringR;
          if (queryArchipelagoWaterChannel(ax, az).inWater || getBaseTerrainHeight(ax, az) < -0.18) {
            const frac = 1 - Math.abs(dDist) / 210;
            maxAdjFactor = Math.max(maxAdjFactor, Math.max(0, frac));
          }
        }
        const smoothF = maxAdjFactor * maxAdjFactor * (3 - 2 * maxAdjFactor);
        const baseY = Math.max(gY, 0.25) + 0.12;
        const yPos = baseY + smoothF * (5.8 - baseY);
        return { yPos, elevated: smoothF > 0.08, inWater: false, groundY: gY };
      };

      for (let i = 0; i < steps; i++) {
        const a0 = centerAngle - halfSpanRad + (i / steps) * halfSpanRad * 2;
        const a1 = centerAngle - halfSpanRad + ((i + 1) / steps) * halfSpanRad * 2;
        const wx0 = Math.cos(a0) * ringR;
        const wz0 = Math.sin(a0) * ringR;
        const wx1 = Math.cos(a1) * ringR;
        const wz1 = Math.sin(a1) * ringR;
        const mx = (wx0 + wx1) * 0.5;
        const mz = (wz0 + wz1) * 0.5;
        if (mx < minWorldX - 40 || mx > maxWorldX + 40 || mz < minWorldZ - 40 || mz > maxWorldZ + 40) continue;

        const s0 = sampleRingY(wx0, wz0);
        const s1 = sampleRingY(wx1, wz1);
        const yPos = (s0.yPos + s1.yPos) * 0.5;
        const gMid = (s0.groundY + s1.groundY) * 0.5;
        const horizLen = Math.hypot(wx1 - wx0, wz1 - wz0);
        const segLen = Math.hypot(horizLen, s1.yPos - s0.yPos) + 0.14;
        const yaw = Math.atan2(wx1 - wx0, wz1 - wz0);
        const pitch = Math.atan2(s1.yPos - s0.yPos, Math.max(0.1, horizLen));
        const isElevated = s0.elevated || s1.elevated;

        const ringSeg = new THREE.Group();
        ringSeg.rotation.order = 'YXZ';
        ringSeg.position.set(mx - x0, yPos, mz - z0);
        ringSeg.rotation.y = yaw;
        ringSeg.rotation.x = -pitch;

        if (isElevated) {
          const slab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width + 1.4, 1.3, segLen)), mats.viaductConcrete);
          slab.position.y = -0.68;
          ringSeg.add(slab);
          for (const side of [-(width * 0.5 + 0.3), width * 0.5 + 0.3]) {
            const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.6, 1.05, segLen)), mats.jerseyBarrier);
            rail.position.set(side, 0.52, 0);
            ringSeg.add(rail);
          }

          if (s0.inWater || s1.inWater || yPos - gMid >= 3.0) {
            if (i % 2 === 0) {
              const baseAnchorY = Math.min(gMid - 0.8, -3.8);
              const pierH = Math.max(1.8, yPos - 0.65 - baseAnchorY);
              const pier = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.15, 1.45, pierH, 8)), mats.viaductConcrete);
              pier.position.set(mx - x0, baseAnchorY + pierH * 0.5, mz - z0);
              const foot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 1.2, 4.4)), mats.curbStone);
              foot.position.set(mx - x0, Math.max(baseAnchorY + 0.6, -1.2), mz - z0);
              const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width * 0.85, 1.2, 2.8)), mats.viaductConcrete);
              cap.position.set(mx - x0, yPos - 1.22, mz - z0);
              cap.rotation.y = yaw;
              group.add(pier, foot, cap);
            }
          } else if (yPos > gMid + 0.4) {
            // Solid concrete embankment fill under ramp transitions
            const wallH = Math.max(0.75, yPos - 0.62 - (gMid - 0.5));
            const emb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width + 0.6, wallH, segLen)), mats.curbStone);
            emb.position.y = -0.62 - wallH * 0.5;
            ringSeg.add(emb);
          }
        }

        const rGeo = trackGeo(new THREE.PlaneGeometry(width, segLen));
        scalePlaneUvs(rGeo, Math.max(1, width / 9), Math.max(1, segLen / 9));
        rGeo.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(rGeo, mats.asphaltHighway);
        mesh.receiveShadow = true;
        ringSeg.add(mesh);

        if (hasMedian) {
          const med = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 0.95, segLen)), mats.jerseyBarrier);
          med.position.y = 0.45;
          ringSeg.add(med);
        } else {
          const centerLineGeo = trackGeo(new THREE.PlaneGeometry(0.24, segLen));
          centerLineGeo.rotateX(-Math.PI / 2);
          const centerLine = new THREE.Mesh(centerLineGeo, mats.lineYellow);
          centerLine.position.y = 0.025;
          ringSeg.add(centerLine);
        }
        group.add(ringSeg);
      }
    };

    addRingArcIfIntersecting(OUTER_RING_MOTORWAY_RADIUS_M, 28, null, true);
    addRingArcIfIntersecting(COASTAL_LOOP_RADIUS_M, 20, null, false);
    addRingArcIfIntersecting(ARCHIPELAGO_RING_RADIUS_M, 24, 5.2, true);

    // 6. Elevated Cross-Island Tollways
    const buildTollwaySegment = (axis: 'ew' | 'ns') => {
      const cfg = axis === 'ew' ? TOLLWAY_EW : TOLLWAY_NS;
      const fixedCoord = axis === 'ew' ? TOLLWAY_EW.z : TOLLWAY_NS.x;
      const minFix = axis === 'ew' ? minWorldZ : minWorldX;
      const maxFix = axis === 'ew' ? maxWorldZ : maxWorldX;
      if (fixedCoord < minFix - 25 || fixedCoord > maxFix + 25) return;

      const alongMin = axis === 'ew' ? minWorldX : minWorldZ;
      const alongMax = axis === 'ew' ? maxWorldX : maxWorldZ;
      const clampedStart = Math.max(axis === 'ew' ? TOLLWAY_EW.minX : TOLLWAY_NS.minZ, alongMin);
      const clampedEnd = Math.min(axis === 'ew' ? TOLLWAY_EW.maxX : TOLLWAY_NS.maxZ, alongMax);
      if (clampedEnd <= clampedStart) return;

      const subSteps = Math.max(16, Math.ceil((clampedEnd - clampedStart) / 20));
      const stepLen = (clampedEnd - clampedStart) / subSteps;
      const width = cfg.halfWidth * 2;
      const matchingTollBridges = SUSPENSION_BRIDGES.filter(
        (br) => br.axis === axis && Math.abs(br.fixedCoord - fixedCoord) < 12
      );
      const isCoveredByBridgeAt = (along: number): boolean =>
        matchingTollBridges.some(
          (br) => along >= br.spanStart - br.rampLen + 1.5 && along <= br.spanEnd + br.rampLen - 1.5
        );

      for (let i = 0; i < subSteps; i++) {
        const a0 = clampedStart + i * stepLen;
        const a1 = a0 + stepLen;
        const am = (a0 + a1) * 0.5;
        // Skip segments already built by SUSPENSION_BRIDGES on the same tollway corridor (zero double-deck Z-fighting!)
        if (isCoveredByBridgeAt(am)) continue;
        const d0 = getTollwayDeckY(
          a0,
          axis === 'ew' ? TOLLWAY_EW.elevatedMinX : TOLLWAY_NS.elevatedMinZ,
          axis === 'ew' ? TOLLWAY_EW.elevatedMaxX : TOLLWAY_NS.elevatedMaxZ,
          cfg.rampLen,
          cfg.deckY,
          axis === 'ew' ? TOLLWAY_EW.minX : TOLLWAY_NS.minZ,
          axis === 'ew' ? TOLLWAY_EW.maxX : TOLLWAY_NS.maxZ
        );
        const d1 = getTollwayDeckY(
          a1,
          axis === 'ew' ? TOLLWAY_EW.elevatedMinX : TOLLWAY_NS.elevatedMinZ,
          axis === 'ew' ? TOLLWAY_EW.elevatedMaxX : TOLLWAY_NS.elevatedMaxZ,
          cfg.rampLen,
          cfg.deckY,
          axis === 'ew' ? TOLLWAY_EW.minX : TOLLWAY_NS.minZ,
          axis === 'ew' ? TOLLWAY_EW.maxX : TOLLWAY_NS.maxZ
        );
        if (!d0 || !d1) continue;

        const wx0 = axis === 'ew' ? a0 : fixedCoord;
        const wz0 = axis === 'ew' ? fixedCoord : a0;
        const wx1 = axis === 'ew' ? a1 : fixedCoord;
        const wz1 = axis === 'ew' ? fixedCoord : a1;
        const water0 = queryArchipelagoWaterChannel(wx0, wz0).inWater;
        const water1 = queryArchipelagoWaterChannel(wx1, wz1).inWater;
        const ref0 = water0 ? 0 : Math.max(0, getBaseTerrainHeight(wx0, wz0));
        const ref1 = water1 ? 0 : Math.max(0, getBaseTerrainHeight(wx1, wz1));
        const y0 = ref0 + (water0 ? Math.max(d0.y, cfg.deckY) : d0.y);
        const y1 = ref1 + (water1 ? Math.max(d1.y, cfg.deckY) : d1.y);
        const ym = (y0 + y1) * 0.5;
        const isSegElevated = d0.elevated || d1.elevated || water0 || water1 || ym > ref0 + 1.1;
        const slope = Math.atan2(y1 - y0, stepLen);
        const realLen = Math.hypot(stepLen, y1 - y0) + 0.06;

        const deckGroup = new THREE.Group();
        deckGroup.rotation.order = 'YXZ';
        deckGroup.position.set(
          (axis === 'ew' ? am : fixedCoord) - x0,
          ym + (isSegElevated ? 0 : 0.14),
          (axis === 'ew' ? fixedCoord : am) - z0
        );
        if (axis === 'ew') deckGroup.rotation.y = Math.PI / 2;
        deckGroup.rotation.x = -slope;

        const roadGeo = trackGeo(new THREE.PlaneGeometry(width, realLen));
        scalePlaneUvs(roadGeo, Math.max(1, width / 9), Math.max(1, realLen / 9));
        roadGeo.rotateX(-Math.PI / 2);
        const road = new THREE.Mesh(roadGeo, mats.asphaltHighway);
        road.position.y = 0.04;
        road.receiveShadow = true;
        deckGroup.add(road);

        const centerLineGeo = trackGeo(new THREE.PlaneGeometry(0.28, realLen));
        centerLineGeo.rotateX(-Math.PI / 2);
        const cLine = new THREE.Mesh(centerLineGeo, mats.lineYellow);
        cLine.position.y = 0.065;
        deckGroup.add(cLine);

        if (isSegElevated) {
          const girderGeo = trackGeo(new THREE.BoxGeometry(width + 1.0, 1.35, realLen));
          const girder = new THREE.Mesh(girderGeo, mats.viaductConcrete);
          girder.position.y = -0.7;
          deckGroup.add(girder);

          for (const sideSign of [-1, 1] as const) {
            // Leave jersey barrier OPEN along any side slip ramp merge window so cars glide onto/off the tollway!
            const hasMergeOpening = TOLLWAY_SIDE_RAMPS.some((rp) => {
              if (rp.axis !== axis || rp.side !== sideSign) return false;
              const dir = rp.topCoord >= rp.groundCoord ? 1 : -1;
              const rLen = Math.abs(rp.topCoord - rp.groundCoord);
              const prog = (am - rp.groundCoord) * dir;
              return prog >= rLen - 8 && prog <= rLen + rp.mergeLen + 6;
            });
            if (hasMergeOpening) continue;
            const side = sideSign * (cfg.halfWidth + 0.15);
            const wallGeo = trackGeo(new THREE.BoxGeometry(0.55, 1.1, realLen));
            const wall = new THREE.Mesh(wallGeo, mats.jerseyBarrier);
            wall.position.set(side, 0.52, 0);
            deckGroup.add(wall);
          }

          if (i % 3 === 0 && ym > 2.2) {
            const pWx = axis === 'ew' ? am : fixedCoord;
            const pWz = axis === 'ew' ? fixedCoord : am;
            const pierWater = water0 || water1;
            const nearCbdCross =
              Math.abs(am) <= CBD_HALF_EXTENT_M + 20 && Math.abs(am - Math.round(am / 200) * 200) < 22;
            const nearSubCross =
              Math.abs(am) <= SUBURB_HALF_EXTENT_M + 20 && Math.abs(am - Math.round(am / 240) * 240) < 18;
            const nearTollInterchange =
              Math.abs(am - (axis === 'ew' ? TOLLWAY_NS.x : TOLLWAY_EW.z)) < 38;

            if (pierWater) {
              // Over Chao Phraya River / sea straits: deep-anchored river pier extending down to -3.2m
              const pierH = ym + 3.2;
              const pier = new THREE.Mesh(sharedPierGeo, mats.viaductConcrete);
              pier.position.set(pWx - x0, ym - pierH * 0.5 - 0.6, pWz - z0);
              pier.scale.y = Math.max(0.25, pierH / 8.2);
              const cap = new THREE.Mesh(sharedCapGeo, mats.viaductConcrete);
              cap.position.set(pWx - x0, ym - 1.25, pWz - z0);
              if (axis === 'ew') cap.rotation.y = Math.PI / 2;
              group.add(pier, cap);
            } else if (!nearCbdCross && !nearSubCross && !nearTollInterchange) {
              const straddleOffset = 14.2;
              const portalGeo = trackGeo(new THREE.BoxGeometry(2.1, ym, 2.5));
              const wideCapGeo = trackGeo(new THREE.BoxGeometry(straddleOffset * 2 + 2.4, 1.35, 3.2));
              for (const side of [-1, 1] as const) {
                const col = new THREE.Mesh(portalGeo, mats.viaductConcrete);
                const colWx = axis === 'ew' ? pWx : pWx + side * straddleOffset;
                const colWz = axis === 'ew' ? pWz + side * straddleOffset : pWz;
                col.position.set(colWx - x0, ym * 0.5 - 0.4, colWz - z0);
                group.add(col);
              }
              const cap = new THREE.Mesh(wideCapGeo, mats.viaductConcrete);
              cap.position.set(pWx - x0, ym - 1.25, pWz - z0);
              if (axis === 'ew') cap.rotation.y = Math.PI / 2;
              group.add(cap);
            }
          }
        }
        group.add(deckGroup);
      }

      const gantryCoord = (clampedStart + clampedEnd) * 0.5;
      const gDeck = !isCoveredByBridgeAt(gantryCoord)
        ? getTollwayDeckY(
            gantryCoord,
            axis === 'ew' ? TOLLWAY_EW.elevatedMinX : TOLLWAY_NS.elevatedMinZ,
            axis === 'ew' ? TOLLWAY_EW.elevatedMaxX : TOLLWAY_NS.elevatedMaxZ,
            cfg.rampLen,
            cfg.deckY,
            axis === 'ew' ? TOLLWAY_EW.minX : TOLLWAY_NS.minZ,
            axis === 'ew' ? TOLLWAY_EW.maxX : TOLLWAY_NS.maxZ
          )
        : null;
      if (gDeck) {
        const gx = axis === 'ew' ? gantryCoord : fixedCoord;
        const gz = axis === 'ew' ? fixedCoord : gantryCoord;
        const gWater = queryArchipelagoWaterChannel(gx, gz).inWater;
        const gy = (gWater ? 0 : Math.max(0, getBaseTerrainHeight(gx, gz))) + (gWater ? Math.max(gDeck.y, cfg.deckY) : gDeck.y);
        const gantry = new THREE.Group();
        gantry.position.set(gx - x0, gy, gz - z0);
        if (axis === 'ew') gantry.rotation.y = Math.PI / 2;

        const postGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 7.8, 8));
        for (const sx of [-cfg.halfWidth - 0.6, cfg.halfWidth + 0.6]) {
          const post = new THREE.Mesh(postGeo, mats.steelPole);
          post.position.set(sx, 3.9, 0);
          gantry.add(post);
        }
        const beamGeo = trackGeo(new THREE.BoxGeometry(width + 1.8, 0.45, 0.45));
        const beam = new THREE.Mesh(beamGeo, mats.steelPole);
        beam.position.set(0, 7.6, 0);
        const boardGeo = trackGeo(new THREE.BoxGeometry(15.5, 2.8, 0.28));
        const board = new THREE.Mesh(boardGeo, mats.tollSignMat);
        board.position.set(0, 6.8, 0);
        gantry.add(beam, board);
        group.add(gantry);
      }
    };

    buildTollwaySegment('ew');
    buildTollwaySegment('ns');

    // 6B. Render all 10 Express Side Slip On-Ramps / Off-Ramps with smooth C1 decks, piers & green entry signs!
    for (const ramp of TOLLWAY_SIDE_RAMPS) {
      const dir = ramp.topCoord >= ramp.groundCoord ? 1 : -1;
      const rampLen = Math.abs(ramp.topCoord - ramp.groundCoord);
      const startAlong = Math.min(ramp.groundCoord - dir * 16, ramp.topCoord + dir * ramp.mergeLen);
      const endAlong = Math.max(ramp.groundCoord - dir * 16, ramp.topCoord + dir * ramp.mergeLen);
      const rampCenterFixed = ramp.tollFixedCoord + ramp.side * TOLLWAY_SIDE_RAMP_CENTER_OFFSET_M;

      const alongMin = ramp.axis === 'ew' ? minWorldX : minWorldZ;
      const alongMax = ramp.axis === 'ew' ? maxWorldX : maxWorldZ;
      const fixMin = ramp.axis === 'ew' ? minWorldZ : minWorldX;
      const fixMax = ramp.axis === 'ew' ? maxWorldZ : maxWorldX;
      if (rampCenterFixed < fixMin - 18 || rampCenterFixed > fixMax + 18) continue;
      if (endAlong < alongMin - 2 || startAlong > alongMax + 2) continue;

      const segStart = Math.max(startAlong, alongMin);
      const segEnd = Math.min(endAlong, alongMax);
      if (segEnd <= segStart) continue;

      const subSteps = Math.max(8, Math.ceil((segEnd - segStart) / 14));
      const stepLen = (segEnd - segStart) / subSteps;
      const rampW = ramp.halfWidth * 2;

      for (let i = 0; i < subSteps; i++) {
        const a0 = segStart + i * stepLen;
        const a1 = a0 + stepLen;
        const am = (a0 + a1) * 0.5;
        const p0 = (a0 - ramp.groundCoord) * dir;
        const p1 = (a1 - ramp.groundCoord) * dir;
        const pm = (am - ramp.groundCoord) * dir;

        const t0 = p0 <= 0 ? 0 : p0 >= rampLen ? 1 : p0 / rampLen;
        const t1 = p1 <= 0 ? 0 : p1 >= rampLen ? 1 : p1 / rampLen;
        const wx0 = ramp.axis === 'ew' ? a0 : rampCenterFixed;
        const wz0 = ramp.axis === 'ew' ? rampCenterFixed : a0;
        const wx1 = ramp.axis === 'ew' ? a1 : rampCenterFixed;
        const wz1 = ramp.axis === 'ew' ? rampCenterFixed : a1;
        const base0 = Math.max(0, getBaseTerrainHeight(wx0, wz0));
        const base1 = Math.max(0, getBaseTerrainHeight(wx1, wz1));
        const y0 = base0 + computeSmoothRampY(t0, ramp.deckY);
        const y1 = base1 + computeSmoothRampY(t1, ramp.deckY);
        const ym = (y0 + y1) * 0.5;
        const slope = Math.atan2(y1 - y0, stepLen);
        const realLen = Math.hypot(stepLen, y1 - y0) + 0.1;
        const inMerge = pm >= rampLen - 4;

        // In merge zone, deck widens inward to meet the main tollway deck flush with zero gap!
        const innerDeckEdge = ramp.tollFixedCoord + ramp.side * (TOLLWAY_EW.halfWidth - 0.6);
        const outerDeckEdge = rampCenterFixed + ramp.side * ramp.halfWidth;
        const segW = inMerge ? Math.abs(outerDeckEdge - innerDeckEdge) : rampW;
        const segCenterFixed = inMerge ? (innerDeckEdge + outerDeckEdge) * 0.5 : rampCenterFixed;

        const segGroup = new THREE.Group();
        segGroup.rotation.order = 'YXZ';
        segGroup.position.set(
          (ramp.axis === 'ew' ? am : segCenterFixed) - x0,
          ym + (ym > base0 + 0.5 ? 0 : 0.14),
          (ramp.axis === 'ew' ? segCenterFixed : am) - z0
        );
        if (ramp.axis === 'ew') segGroup.rotation.y = Math.PI / 2;
        segGroup.rotation.x = -slope;

        const deckGeo = trackGeo(new THREE.PlaneGeometry(segW, realLen));
        scalePlaneUvs(deckGeo, Math.max(1, segW / 6), Math.max(1, realLen / 8));
        deckGeo.rotateX(-Math.PI / 2);
        const deckMesh = new THREE.Mesh(deckGeo, mats.asphaltHighway);
        deckMesh.position.y = 0.04;
        deckMesh.receiveShadow = true;
        segGroup.add(deckMesh);

        // Center dashed lane guide on slip ramp
        if (i % 2 === 0) {
          const dashGeo = trackGeo(new THREE.PlaneGeometry(0.18, realLen * 0.58));
          dashGeo.rotateX(-Math.PI / 2);
          const dash = new THREE.Mesh(dashGeo, mats.lineWhite);
          dash.position.y = 0.065;
          segGroup.add(dash);
        }

        if (ym > base0 + 0.55) {
          const girderGeo = trackGeo(new THREE.BoxGeometry(segW + 0.5, 0.95, realLen));
          const girder = new THREE.Mesh(girderGeo, mats.viaductConcrete);
          girder.position.y = -0.5;
          segGroup.add(girder);

          // Outer guardrail always protects drivers; inner guardrail stops before merge zone!
          const outerLocalX = (ramp.axis === 'ew' ? -ramp.side : ramp.side) * (segW * 0.5 + 0.12);
          const outerWall = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(0.45, 0.98, realLen)),
            mats.jerseyBarrier
          );
          outerWall.position.set(outerLocalX, 0.48, 0);
          segGroup.add(outerWall);

          if (!inMerge) {
            const innerWall = new THREE.Mesh(
              trackGeo(new THREE.BoxGeometry(0.42, 0.92, realLen)),
              mats.jerseyBarrier
            );
            innerWall.position.set(-outerLocalX, 0.45, 0);
            segGroup.add(innerWall);
          }

          if (i % 3 === 1 && ym > base0 + 2.0) {
            const pierH = ym - base0;
            const pier = new THREE.Mesh(
              trackGeo(new THREE.BoxGeometry(1.5, pierH, 1.7)),
              mats.viaductConcrete
            );
            pier.position.set(
              (ramp.axis === 'ew' ? am : segCenterFixed) - x0,
              base0 + pierH * 0.5 - 0.35,
              (ramp.axis === 'ew' ? segCenterFixed : am) - z0
            );
            group.add(pier);
          }
        }
        group.add(segGroup);
      }

      // Overhead Expressway On-Ramp Entry Sign Gantry right at the ground entrance!
      const entryAlong = ramp.groundCoord + dir * 4;
      const entryWx = ramp.axis === 'ew' ? entryAlong : rampCenterFixed;
      const entryWz = ramp.axis === 'ew' ? rampCenterFixed : entryAlong;
      if (entryWx >= minWorldX && entryWx < maxWorldX && entryWz >= minWorldZ && entryWz < maxWorldZ) {
        const entryY = Math.max(0, getBaseTerrainHeight(entryWx, entryWz));
        const signGroup = new THREE.Group();
        signGroup.position.set(entryWx - x0, entryY, entryWz - z0);
        if (ramp.axis === 'ew') signGroup.rotation.y = Math.PI / 2;
        const postGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 8));
        for (const px of [-ramp.halfWidth - 0.55, ramp.halfWidth + 0.55]) {
          const p = new THREE.Mesh(postGeo, mats.steelPole);
          p.position.set(px, 3.1, 0);
          signGroup.add(p);
        }
        const beam = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(rampW + 1.5, 0.32, 0.32)),
          mats.steelPole
        );
        beam.position.set(0, 6.0, 0);
        const board = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(8.6, 1.75, 0.24)),
          mats.tollSignMat
        );
        board.position.set(0, 5.4, 0);
        signGroup.add(beam, board);
        group.add(signGroup);
      }
    }

    // 6C. Sweeping Curved Elevated Interchange Slip-Loops at (-800, -800)
    for (const loop of TOLLWAY_INTERCHANGE_LOOPS) {
      if (
        loop.cx + loop.radius + 14 < minWorldX ||
        loop.cx - loop.radius - 14 >= maxWorldX ||
        loop.cz + loop.radius + 14 < minWorldZ ||
        loop.cz - loop.radius - 14 >= maxWorldZ
      ) {
        continue;
      }
      const arcSegs = 14;
      const arcLenTotal = (loop.endAngle - loop.startAngle) * loop.radius;
      const segLen = arcLenTotal / arcSegs + 1.2;
      const segW = loop.halfWidth * 2;
      for (let s = 0; s < arcSegs; s++) {
        const aMid = loop.startAngle + ((s + 0.5) / arcSegs) * (loop.endAngle - loop.startAngle);
        const wx = loop.cx + Math.cos(aMid) * loop.radius;
        const wz = loop.cz + Math.sin(aMid) * loop.radius;
        if (wx < minWorldX - 18 || wx >= maxWorldX + 18 || wz < minWorldZ - 18 || wz >= maxWorldZ + 18) continue;
        const segGroup = new THREE.Group();
        segGroup.position.set(wx - x0, loop.deckY, wz - z0);
        // Tangent heading along increasing angle: (-sin(a), cos(a))
        segGroup.rotation.y = Math.atan2(-Math.sin(aMid), Math.cos(aMid));

        const deckMesh = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(segW, 0.24, segLen)),
          mats.asphaltHighway
        );
        deckMesh.position.y = -0.1;
        const girderMesh = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(segW + 0.5, 1.05, segLen)),
          mats.viaductConcrete
        );
        girderMesh.position.y = -0.7;
        const wallL = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.45, 0.96, segLen)),
          mats.jerseyBarrier
        );
        wallL.position.set(-segW * 0.5 - 0.12, 0.45, 0);
        const wallR = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.45, 0.96, segLen)),
          mats.jerseyBarrier
        );
        wallR.position.set(segW * 0.5 + 0.12, 0.45, 0);
        segGroup.add(deckMesh, girderMesh, wallL, wallR);
        if (s % 2 === 0) {
          const dashGeo = trackGeo(new THREE.PlaneGeometry(0.18, segLen * 0.52));
          dashGeo.rotateX(-Math.PI / 2);
          const dash = new THREE.Mesh(dashGeo, mats.lineWhite);
          dash.position.y = 0.06;
          segGroup.add(dash);
        }
        group.add(segGroup);

        if (s % 3 === 1) {
          const base0 = Math.max(0, getBaseTerrainHeight(wx, wz));
          const pierH = Math.max(1, loop.deckY - base0 - 0.5);
          const pier = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(1.75, pierH, 1.9)),
            mats.viaductConcrete
          );
          pier.position.set(wx - x0, base0 + pierH * 0.5 - 0.2, wz - z0);
          group.add(pier);
        }
      }
    }

    // 7. Animated Toll Plazas
    for (const tp of TOLL_PLAZAS) {
      if (tp.x < minWorldX || tp.x >= maxWorldX || tp.z < minWorldZ || tp.z >= maxWorldZ) continue;
      const plazaDeckY = tp.axis === 'ns' ? TOLLWAY_NS.deckY : TOLLWAY_EW.deckY;
      const baseY = (tp.elevated ? plazaDeckY : 0) + Math.max(0, getBaseTerrainHeight(tp.x, tp.z));
      const plazaGroup = new THREE.Group();
      plazaGroup.position.set(tp.x - x0, baseY, tp.z - z0);
      if (tp.axis === 'ew') plazaGroup.rotation.y = Math.PI / 2;

      const roofGeo = trackGeo(new THREE.BoxGeometry(tp.halfWidth * 2 + 4, 1.35, 11.5));
      const roof = new THREE.Mesh(roofGeo, mats.tollCanopyMat);
      roof.position.set(0, 6.8, 0);
      // Proportionate 15.6 x 2.7m Easy Pass fascia board (matches 1024x192 texture aspect cleanly!)
      const fasciaGeo = trackGeo(new THREE.BoxGeometry(15.6, 2.7, 0.35));
      const fasciaFront = new THREE.Mesh(fasciaGeo, mats.tollSignMat);
      fasciaFront.position.set(0, 7.1, 5.85);
      const fasciaBack = new THREE.Mesh(fasciaGeo, mats.tollSignMat);
      fasciaBack.position.set(0, 7.1, -5.85);
      plazaGroup.add(roof, fasciaFront, fasciaBack);

      const boothGeo = trackGeo(new THREE.BoxGeometry(1.7, 3.1, 4.4));
      const pillarGeo = trackGeo(new THREE.BoxGeometry(0.8, 6.8, 0.8));
      const armGeo = trackGeo(new THREE.BoxGeometry(4.1, 0.16, 0.16));
      armGeo.translate(2.05, 0, 0);

      const arms: THREE.Object3D[] = [];
      const boothXs = [-11.5, -5.75, 0, 5.75, 11.5];
      for (let i = 0; i < boothXs.length; i++) {
        const bx = boothXs[i];
        const booth = new THREE.Mesh(boothGeo, mats.jerseyBarrier);
        booth.position.set(bx, 1.55, 0);
        const pillar = new THREE.Mesh(pillarGeo, mats.steelPole);
        pillar.position.set(bx, 3.4, 0);
        plazaGroup.add(booth, pillar);

        if (!tp.elevated) {
          const bWx = tp.axis === 'ew' ? tp.x : tp.x + bx;
          const bWz = tp.axis === 'ew' ? tp.z - bx : tp.z;
          const halfX = tp.axis === 'ew' ? 2.2 : 0.85;
          const halfZ = tp.axis === 'ew' ? 0.85 : 2.2;
          colliders.push({
            minX: bWx - halfX,
            maxX: bWx + halfX,
            minZ: bWz - halfZ,
            maxZ: bWz + halfZ,
          });
        }

        if (i < boothXs.length - 1) {
          const armPivot = new THREE.Group();
          armPivot.userData.dynamic = true;
          armPivot.position.set(bx + 0.9, 1.25, 1.6);
          const armMesh = new THREE.Mesh(armGeo, mats.barrierArmMat);
          armMesh.userData.dynamic = true;
          armPivot.add(armMesh);
          plazaGroup.add(armPivot);
          arms.push(armPivot);
        }
      }

      group.add(plazaGroup);
      tollGates.push({ plazaId: tp.id, x: tp.x, z: tp.z, arms, openRatio: 0 });
    }

    // 7B. Iconic 3D Cable-Stayed Suspension Bridges & Marina Arches connecting all 5 Islands!
    for (const br of SUSPENSION_BRIDGES) {
      const fixedInChunk =
        br.axis === 'ew'
          ? br.fixedCoord >= minWorldZ - 48 && br.fixedCoord <= maxWorldZ + 48
          : br.fixedCoord >= minWorldX - 48 && br.fixedCoord <= maxWorldX + 48;
      if (!fixedInChunk) continue;

      const minAlong = br.axis === 'ew' ? minWorldX : minWorldZ;
      const maxAlong = br.axis === 'ew' ? maxWorldX : maxWorldZ;
      const brMin = br.spanStart - br.rampLen;
      const brMax = br.spanEnd + br.rampLen;
      if (maxAlong < brMin || minAlong > brMax) continue;

      const segStart = Math.max(minAlong, brMin);
      const segEnd = Math.min(maxAlong, brMax);
      const step = 8;
      const deckW = br.halfWidth * 2;
      const pylonMat =
        br.style === 'rama8_gold'
          ? mats.bridgePylonGold
          : br.style === 'marina_arch'
          ? mats.goldAccent
          : mats.bridgePylonWhite;

      // Elevated C1 Smooth Road Deck + Asphalt + Barriers + Support Piers
      for (let a = segStart; a < segEnd; a += step) {
        const aNext = Math.min(segEnd, a + step);
        const aMid = (a + aNext) * 0.5;
        const segLen = aNext - a;
        if (segLen < 0.5) continue;

        const d0 = getSuspensionBridgeDeckY(br, a);
        const d1 = getSuspensionBridgeDeckY(br, aNext);
        const y0 = d0 ? d0.y : 0;
        const y1 = d1 ? d1.y : 0;
        const yMid = (y0 + y1) * 0.5;
        const slopePitch = Math.atan2(y1 - y0, segLen);
        const hypLen = Math.hypot(segLen, y1 - y0) + 0.02;

        const deckSeg = new THREE.Group();
        deckSeg.rotation.order = 'YXZ';
        if (br.axis === 'ew') {
          deckSeg.position.set(aMid - x0, yMid, br.fixedCoord - z0);
          deckSeg.rotation.y = Math.PI / 2;
        } else {
          deckSeg.position.set(br.fixedCoord - x0, yMid, aMid - z0);
        }
        deckSeg.rotation.x = -slopePitch;

        const slab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(deckW + 1.4, 1.25, hypLen)), mats.viaductConcrete);
        slab.position.y = -0.64;
        slab.receiveShadow = true;
        slab.castShadow = !disableChunkShadows;

        const asphGeo = trackGeo(new THREE.PlaneGeometry(deckW - 0.6, hypLen));
        scalePlaneUvs(asphGeo, deckW / 9, hypLen / 9);
        asphGeo.rotateX(-Math.PI / 2);
        const asph = new THREE.Mesh(asphGeo, mats.asphaltHighway);
        asph.position.y = 0.02;
        asph.receiveShadow = true;

        const yellowL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.04, hypLen)), mats.lineYellow);
        yellowL.position.set(-0.22, 0.03, 0);
        const yellowR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.04, hypLen)), mats.lineYellow);
        yellowR.position.set(0.22, 0.03, 0);

        const railL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 1.15, hypLen)), mats.jerseyBarrier);
        railL.position.set(-(br.halfWidth + 0.3), 0.56, 0);
        const railR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 1.15, hypLen)), mats.jerseyBarrier);
        railR.position.set(br.halfWidth + 0.3, 0.56, 0);

        deckSeg.add(slab, asph, yellowL, yellowR, railL, railR);
        group.add(deckSeg);

        const pwX = br.axis === 'ew' ? aMid : br.fixedCoord;
        const pwZ = br.axis === 'ew' ? br.fixedCoord : aMid;
        const waterInfo = queryArchipelagoWaterChannel(pwX, pwZ);
        const gMid = getBaseTerrainHeight(pwX, pwZ);

        // Solid concrete approach embankment walls filling beneath low ramps on dry land (including elevated Island 4 terrain!)
        if (!waterInfo.inWater && yMid > gMid + 0.32 && yMid - gMid <= 4.5) {
          const wallH = Math.max(0.7, yMid - 0.64 - (gMid - 0.55));
          const embMesh = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(deckW + 1.0, wallH, hypLen + 0.08)),
            mats.curbStone
          );
          embMesh.position.y = -0.64 - wallH * 0.5;
          embMesh.receiveShadow = true;
          deckSeg.add(embMesh);
        }

        // Tapered barrier start/end caps so bridge jersey rails don't cut off abruptly
        if (a <= brMin + step || aNext >= brMax - step) {
          for (const side of [-(br.halfWidth + 0.3), br.halfWidth + 0.3]) {
            const wing = new THREE.Mesh(
              trackGeo(new THREE.BoxGeometry(0.95, 1.0, 2.4)),
              mats.curbStone
            );
            wing.position.set(side, 0.25, a <= brMin + step ? -hypLen * 0.45 : hypLen * 0.45);
            wing.rotation.x = a <= brMin + step ? 0.35 : -0.35;
            deckSeg.add(wing);
          }
        }

        // Warm bridge deck architectural streetlamps every ~48m
        if (Math.floor(a / 48) !== Math.floor(aNext / 48) && yMid >= 4.2) {
          for (const s of [-1, 1] as const) {
            const lampPost = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.11, 5.4, 6)), mats.darkSteel);
            lampPost.position.set(s * (br.halfWidth + 0.35), 2.9, 0);
            const lampHead = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.85, 0.16, 0.3)), mats.lampBulb);
            lampHead.position.set(s * (br.halfWidth - 0.25), 5.6, 0);
            deckSeg.add(lampPost, lampHead);
          }
        }

        // Grounded support piers every ~48m: ALL water spans (including shallow shorelines!) anchored down to seabed -3.8m with flared pile caps!
        if (Math.floor(a / 48) !== Math.floor(aNext / 48) && (waterInfo.inWater || yMid > 4.6)) {
          const nearCrossStreet =
            !waterInfo.inWater &&
            (Math.abs(aMid - Math.round(aMid / CBD_BLOCK_SPACING_M) * CBD_BLOCK_SPACING_M) < 28 ||
              Math.abs(aMid - (br.axis === 'ew' ? TOLLWAY_NS.x : TOLLWAY_EW.z)) < 30);
          const baseAnchorY = waterInfo.inWater ? Math.min(gMid - 0.8, -3.8) : gMid - 0.7;
          const pierH = Math.max(2.0, yMid - 0.65 - baseAnchorY);

          if (waterInfo.inWater) {
            const riverColGeo = trackGeo(new THREE.CylinderGeometry(1.05, 1.4, pierH, 10));
            const footGeo = trackGeo(new THREE.BoxGeometry(3.8, 1.25, 3.8));
            const riverCapGeo = trackGeo(new THREE.BoxGeometry(deckW * 0.92, 1.3, 2.9));
            const lat = br.halfWidth * 0.56;
            for (const s of [-1, 1] as const) {
              const colX = (br.axis === 'ew' ? aMid : br.fixedCoord + s * lat) - x0;
              const colZ = (br.axis === 'ew' ? br.fixedCoord + s * lat : aMid) - z0;
              const col = new THREE.Mesh(riverColGeo, mats.viaductConcrete);
              col.position.set(colX, baseAnchorY + pierH * 0.5, colZ);
              const footing = new THREE.Mesh(footGeo, mats.curbStone);
              footing.position.set(colX, Math.max(baseAnchorY + 0.6, -1.15), colZ);
              group.add(col, footing);
            }
            const cap = new THREE.Mesh(riverCapGeo, mats.viaductConcrete);
            cap.position.set(pwX - x0, yMid - 1.25, pwZ - z0);
            if (br.axis === 'ew') cap.rotation.y = Math.PI / 2;
            group.add(cap);
          } else if (yMid >= 5.2 && !nearCrossStreet) {
            const colGeo = trackGeo(new THREE.BoxGeometry(1.85, pierH, 2.2));
            const capGeo = trackGeo(new THREE.BoxGeometry(deckW + 9.0, 1.3, 2.8));
            const lat = br.halfWidth + 4.4;
            for (const s of [-1, 1] as const) {
              const col = new THREE.Mesh(colGeo, mats.viaductConcrete);
              col.position.set(
                (br.axis === 'ew' ? aMid : br.fixedCoord + s * lat) - x0,
                baseAnchorY + pierH * 0.5,
                (br.axis === 'ew' ? br.fixedCoord + s * lat : aMid) - z0
              );
              group.add(col);
            }
            const cap = new THREE.Mesh(capGeo, mats.viaductConcrete);
            cap.position.set(pwX - x0, yMid - 1.25, pwZ - z0);
            if (br.axis === 'ew') cap.rotation.y = Math.PI / 2;
            group.add(cap);
          }
        }
      }

      // Twin Iconic Tapered Architectural A-Frame Pylons & Radiating Harp Stay Cables!
      const spanLen = br.spanEnd - br.spanStart;
      const pylonCoords =
        br.style === 'marina_arch'
          ? [(br.spanStart + br.spanEnd) * 0.5]
          : [br.spanStart + spanLen * 0.28, br.spanStart + spanLen * 0.72];

      for (const pCoord of pylonCoords) {
        if (pCoord < minAlong - 20 || pCoord > maxAlong + 20) continue;
        const pylonGroup = new THREE.Group();
        if (br.axis === 'ew') {
          pylonGroup.position.set(pCoord - x0, 0, br.fixedCoord - z0);
          pylonGroup.rotation.y = Math.PI / 2;
        } else {
          pylonGroup.position.set(br.fixedCoord - x0, 0, pCoord - z0);
        }

        const totalH = br.deckY + br.pylonHeight;
        const legSpread = br.halfWidth + 2.8;

        // Heavy seabed-anchored concrete pedestal plinths under each pylon leg
        const pedGeo = trackGeo(new THREE.BoxGeometry(4.8, 5.4, 6.2));
        for (const side of [-1, 1] as const) {
          const ped = new THREE.Mesh(pedGeo, mats.curbStone);
          ped.position.set(side * (legSpread * 0.88), -1.4, 0);
          pylonGroup.add(ped);
        }
        const tiePed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(legSpread * 1.9, 2.2, 4.4)), mats.viaductConcrete);
        tiePed.position.set(0, -1.2, 0);
        pylonGroup.add(tiePed);

        // Tapered chamfered architectural A-frame twin legs (wider base, sleek upper shaft!)
        for (const side of [-1, 1] as const) {
          const legTilt = side * 0.125;
          const legGeo = trackGeo(new THREE.CylinderGeometry(1.15, 2.05, totalH + 4, 4));
          legGeo.rotateY(Math.PI / 4);
          const leg = new THREE.Mesh(legGeo, pylonMat);
          leg.position.set(side * (legSpread * 0.6), totalH * 0.5 - 1.2, 0);
          leg.rotation.z = legTilt;
          leg.castShadow = !disableChunkShadows;
          pylonGroup.add(leg);
        }

        // Architectural recessed crossbeams & sleek tapered crown finial
        const lowerBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(legSpread * 1.82, 2.0, 2.4)), mats.viaductConcrete);
        lowerBeam.position.set(0, br.deckY - 1.15, 0);
        const midBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(legSpread * 1.48, 2.1, 2.1)), pylonMat);
        midBeam.position.set(0, br.deckY + br.pylonHeight * 0.42, 0);
        const upperBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(legSpread * 0.96, 2.2, 2.1)), pylonMat);
        upperBeam.position.set(0, br.deckY + br.pylonHeight * 0.82, 0);
        const crownCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.3, 2.2, 2.2, 4)), pylonMat);
        crownCap.rotation.y = Math.PI / 4;
        crownCap.position.set(0, totalH + 0.3, 0);
        const crownSpire = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.72, 6.4, 8)), pylonMat);
        crownSpire.position.set(0, totalH + 4.0, 0);
        const crownBeacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.42, 8, 8)), mats.lampBulb);
        crownBeacon.position.set(0, totalH + 7.4, 0);
        pylonGroup.add(lowerBeam, midBeam, upperBeam, crownCap, crownSpire, crownBeacon);

        // Harp Stay Cables anchored cleanly FROM upper pylon legs DOWN to both bridge deck rails
        const cableCount = 7;
        const maxCableReach = Math.max(36, Math.min(96, spanLen * 0.28));
        const upAxis = new THREE.Vector3(0, 1, 0);
        const pTop = new THREE.Vector3();
        const pBot = new THREE.Vector3();
        const cVec = new THREE.Vector3();
        const cQuat = new THREE.Quaternion();
        for (let k = 1; k <= cableCount; k++) {
          const frac = k / cableCount;
          const anchorTopY = br.deckY + br.pylonHeight * (0.42 + frac * 0.48);
          const anchorDist = frac * maxCableReach;
          const topXAbs = legSpread * (0.62 - frac * 0.24);
          const botXAbs = br.halfWidth + 0.35;
          for (const dir of [-1, 1] as const) {
            for (const side of [-1, 1] as const) {
              pTop.set(side * topXAbs, anchorTopY, 0);
              pBot.set(side * botXAbs, br.deckY + 0.85, dir * anchorDist);
              cVec.subVectors(pTop, pBot);
              const cLen = cVec.length();
              if (cLen < 1) continue;
              cVec.normalize();
              cQuat.setFromUnitVectors(upAxis, cVec);
              const cable = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.18, cLen, 6)), mats.bridgeCableMat);
              cable.position.addVectors(pTop, pBot).multiplyScalar(0.5);
              cable.quaternion.copy(cQuat);
              pylonGroup.add(cable);
            }
          }
        }
        group.add(pylonGroup);
      }
    }

    // 8. Elevated BTS Skytrain Viaduct along X = 600 in CBD
    if (
      BTS_SKYTRAIN_CORRIDOR.x >= minWorldX - 15 &&
      BTS_SKYTRAIN_CORRIDOR.x <= maxWorldX + 15 &&
      maxWorldZ >= BTS_SKYTRAIN_CORRIDOR.minZ &&
      minWorldZ <= BTS_SKYTRAIN_CORRIDOR.maxZ
    ) {
      const zS = Math.max(BTS_SKYTRAIN_CORRIDOR.minZ, minWorldZ);
      const zE = Math.min(BTS_SKYTRAIN_CORRIDOR.maxZ, maxWorldZ);
      const len = zE - zS;
      if (len > 2) {
        const btsGeo = trackGeo(new THREE.BoxGeometry(9.2, 1.6, len));
        const btsDeck = new THREE.Mesh(btsGeo, mats.viaductConcrete);
        btsDeck.position.set(BTS_SKYTRAIN_CORRIDOR.x - x0, BTS_SKYTRAIN_CORRIDOR.deckY, (zS + zE) * 0.5 - z0);
        group.add(btsDeck);

        // Dual steel running rails & safety parapet curbs aligned flush beneath train bogies
        const railGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.16, len));
        for (const rxOff of [-0.98, 0.98]) {
          const rail = new THREE.Mesh(railGeo, mats.steelPole);
          rail.position.set(BTS_SKYTRAIN_CORRIDOR.x + rxOff - x0, BTS_SKYTRAIN_CORRIDOR.deckY + 0.88, (zS + zE) * 0.5 - z0);
          group.add(rail);
        }
        const parapetGeo = trackGeo(new THREE.BoxGeometry(0.35, 0.75, len));
        for (const pxOff of [-4.45, 4.45]) {
          const para = new THREE.Mesh(parapetGeo, mats.jerseyBarrier);
          para.position.set(BTS_SKYTRAIN_CORRIDOR.x + pxOff - x0, BTS_SKYTRAIN_CORRIDOR.deckY + 1.05, (zS + zE) * 0.5 - z0);
          group.add(para);
        }

        // Elevated BTS Station Platforms, Supported Roof Canopies & Pedestrian Stairs
        const stColGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 4.2, 6));
        const stBeamGeo = trackGeo(new THREE.BoxGeometry(10.8, 0.38, 0.45));
        for (const st of liveBtsStations) {
          if (st.z >= zS - 18 && st.z <= zE + 18) {
            const localStZ = st.z - z0;
            const localStX = BTS_SKYTRAIN_CORRIDOR.x - x0;
            for (const side of [-1, 1] as const) {
              const plat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 0.45, 46)), mats.sidewalkConcrete);
              plat.position.set(localStX + side * 3.4, BTS_SKYTRAIN_CORRIDOR.deckY + 1.4, localStZ);
              const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.0, 0.28, 48)), mats.tollCanopyMat);
              roof.position.set(localStX + side * 3.4, BTS_SKYTRAIN_CORRIDOR.deckY + 5.6, localStZ);
              group.add(plat, roof);
              // 6 steel canopy support columns per platform
              for (const czOff of [-20, -12, -4, 4, 12, 20]) {
                const sc = new THREE.Mesh(stColGeo, mats.steelPole);
                sc.position.set(localStX + side * 4.5, BTS_SKYTRAIN_CORRIDOR.deckY + 3.5, localStZ + czOff);
                group.add(sc);
              }
            }
            // Cross-beams tying both station canopies together
            for (const czOff of [-16, 0, 16]) {
              const beam = new THREE.Mesh(stBeamGeo, mats.darkSteel);
              beam.position.set(localStX, BTS_SKYTRAIN_CORRIDOR.deckY + 5.45, localStZ + czOff);
              group.add(beam);
            }
            // Ground-to-platform pedestrian access stairs descending cleanly onto the sidewalks (±13.6m)
            for (const side of [-1, 1] as const) {
              const stairLen = 14.5;
              const stairSlope = Math.atan2(BTS_SKYTRAIN_CORRIDOR.deckY + 1.0, stairLen);
              const stairMesh = new THREE.Mesh(
                trackGeo(new THREE.BoxGeometry(2.4, 0.45, Math.hypot(stairLen, BTS_SKYTRAIN_CORRIDOR.deckY + 1.0))),
                mats.sidewalkConcrete
              );
              stairMesh.position.set(localStX + side * 13.4, (BTS_SKYTRAIN_CORRIDOR.deckY + 1.0) * 0.5, localStZ + 29);
              stairMesh.rotation.x = stairSlope;
              const bridgeWalk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.2, 0.4, 3.0)), mats.sidewalkConcrete);
              bridgeWalk.position.set(localStX + side * 8.8, BTS_SKYTRAIN_CORRIDOR.deckY + 1.25, localStZ + 21.5);
              group.add(stairMesh, bridgeWalk);
            }
          }
        }

        // Portal Straddle Bents outside X=600 surface avenue & sidewalks (±14.0m), with physical colliders
        const btsColGeo = trackGeo(new THREE.BoxGeometry(1.9, BTS_SKYTRAIN_CORRIDOR.deckY, 2.2));
        const btsCapGeo = trackGeo(new THREE.BoxGeometry(29.8, 1.35, 2.8));
        for (let pz = zS + 25; pz < zE; pz += 50) {
          if (Math.abs(pz - Math.round(pz / CBD_BLOCK_SPACING_M) * CBD_BLOCK_SPACING_M) < 22) continue;
          if (Math.abs(pz - TOLLWAY_EW.z) < 24) continue;
          for (const side of [-1, 1] as const) {
            const colWx = BTS_SKYTRAIN_CORRIDOR.x + side * 14.0;
            const col = new THREE.Mesh(btsColGeo, mats.viaductConcrete);
            col.position.set(colWx - x0, BTS_SKYTRAIN_CORRIDOR.deckY * 0.5, pz - z0);
            group.add(col);
            colliders.push({
              minX: colWx - 1.0,
              maxX: colWx + 1.0,
              minZ: pz - 1.15,
              maxZ: pz + 1.15,
            });
          }
          const cap = new THREE.Mesh(btsCapGeo, mats.viaductConcrete);
          cap.position.set(BTS_SKYTRAIN_CORRIDOR.x - x0, BTS_SKYTRAIN_CORRIDOR.deckY - 1.35, pz - z0);
          group.add(cap);
        }
      }
    }

    // 9. Sculpted Victory Monument Landmark + Sleek White Architectural Pedestrian Skywalk + Boulevard Planters & Bus Shelters!
    if (minWorldX <= 130 && maxWorldX >= -130 && minWorldZ <= 130 && maxWorldZ >= -130) {
      // Build Victory Monument ONCE inside chunk (0, 0) (fixes 4x overlapping Z-fighting copies!)
      if (cx === 0 && cz === 0) {
        const roundGroup = new THREE.Group();
        roundGroup.position.set(-x0, 0, -z0);

        const asphaltRingGeo = trackGeo(
          new THREE.RingGeometry(VICTORY_ROUNDABOUT_SPEC.islandRadius - 0.5, VICTORY_ROUNDABOUT_SPEC.outerRadius, 48)
        );
        asphaltRingGeo.rotateX(-Math.PI / 2);
        const asphaltRing = new THREE.Mesh(asphaltRingGeo, mats.asphaltCity);
        asphaltRing.position.y = 0.095;
        asphaltRing.receiveShadow = true;

        const yellowRingGeo = trackGeo(
          new THREE.RingGeometry(VICTORY_ROUNDABOUT_SPEC.islandRadius + 1.2, VICTORY_ROUNDABOUT_SPEC.islandRadius + 1.6, 48)
        );
        yellowRingGeo.rotateX(-Math.PI / 2);
        const yellowRing = new THREE.Mesh(yellowRingGeo, mats.lineYellow);
        yellowRing.position.y = 0.118;

        const curbRingGeo = trackGeo(
          new THREE.CylinderGeometry(VICTORY_ROUNDABOUT_SPEC.islandRadius, VICTORY_ROUNDABOUT_SPEC.islandRadius + 0.4, 0.36, 40)
        );
        const curbRing = new THREE.Mesh(curbRingGeo, mats.marbleCivic);
        curbRing.position.y = 0.18;

        const lawnGeo = trackGeo(
          new THREE.CylinderGeometry(VICTORY_ROUNDABOUT_SPEC.islandRadius - 1.1, VICTORY_ROUNDABOUT_SPEC.islandRadius - 0.8, 0.44, 36)
        );
        const lawn = new THREE.Mesh(lawnGeo, mats.parkGrass);
        lawn.position.y = 0.24;

        // Stepped marble memorial plinth + 5 sculpted bronze hero figures (torso + shoulders + head + banner!)
        const plinthGeo = trackGeo(new THREE.CylinderGeometry(7.6, 9.8, 3.2, 10));
        const plinth = new THREE.Mesh(plinthGeo, mats.marbleCivic);
        plinth.position.y = 1.8;
        const heroPedGeo = trackGeo(new THREE.BoxGeometry(1.5, 2.6, 1.5));
        const heroLegsGeo = trackGeo(new THREE.BoxGeometry(0.58, 1.1, 0.36));
        const heroTorsoGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.95, 0.42));
        const heroHeadGeo = trackGeo(new THREE.SphereGeometry(0.24, 8, 8));
        const heroArmGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.11, 1.15, 6));

        const obeliskCoreGeo = trackGeo(new THREE.CylinderGeometry(1.4, 3.1, 35, 5));
        const obeliskCore = new THREE.Mesh(obeliskCoreGeo, mats.artDecoLimestone);
        obeliskCore.position.y = 20.4;
        obeliskCore.castShadow = !disableChunkShadows;

        const finGeo = trackGeo(new THREE.BoxGeometry(0.95, 32.5, 3.4));
        for (let f = 0; f < 5; f++) {
          const ang = (f / 5) * Math.PI * 2;
          const fin = new THREE.Mesh(finGeo, mats.marbleCivic);
          fin.position.set(Math.sin(ang) * 2.55, 19.2, Math.cos(ang) * 2.55);
          fin.rotation.y = ang;
          fin.castShadow = !disableChunkShadows;
          roundGroup.add(fin);

          const hx = Math.sin(ang) * 6.8;
          const hz = Math.cos(ang) * 6.8;
          const ped = new THREE.Mesh(heroPedGeo, mats.darkSteel);
          ped.position.set(hx, 3.2, hz);
          ped.rotation.y = ang;

          const hero = new THREE.Group();
          hero.position.set(hx, 4.5, hz);
          hero.rotation.y = ang;
          const legs = new THREE.Mesh(heroLegsGeo, mats.goldAccent);
          legs.position.y = 0.55;
          const torso = new THREE.Mesh(heroTorsoGeo, mats.goldAccent);
          torso.position.y = 1.52;
          const head = new THREE.Mesh(heroHeadGeo, mats.goldAccent);
          head.position.y = 2.22;
          const armR = new THREE.Mesh(heroArmGeo, mats.goldAccent);
          armR.position.set(0.46, 1.95, 0.2);
          armR.rotation.x = -0.55;
          hero.add(legs, torso, head, armR);
          roundGroup.add(ped, hero);
        }

        // Sleek Continuous Circular Architectural Pedestrian Skywalk Ring (zero boxy chord seams!)
        const skywalkR = 45.5;
        const skywalkY = 7.1;
        const innerR = skywalkR - 1.65;
        const outerR = skywalkR + 1.65;
        const swSegs = 48;

        // Smooth circular concrete deck top & underside soffit
        const deckTopGeo = trackGeo(new THREE.RingGeometry(innerR, outerR, swSegs));
        deckTopGeo.rotateX(-Math.PI / 2);
        const deckTop = new THREE.Mesh(deckTopGeo, mats.marbleCivic);
        deckTop.position.y = skywalkY + 0.34;
        deckTop.receiveShadow = true;

        const deckBotGeo = trackGeo(new THREE.RingGeometry(innerR, outerR, swSegs));
        deckBotGeo.rotateX(Math.PI / 2);
        const deckBot = new THREE.Mesh(deckBotGeo, mats.viaductConcrete);
        deckBot.position.y = skywalkY - 0.32;
        roundGroup.add(deckTop, deckBot);

        // Continuous dark-steel edge fascia rims + smooth tinted glass balustrades (2 draw calls total!)
        const outerFasciaGeo = trackGeo(new THREE.CylinderGeometry(outerR, outerR, 0.72, swSegs, 1, true));
        const innerFasciaGeo = trackGeo(new THREE.CylinderGeometry(innerR, innerR, 0.72, swSegs, 1, true));
        const outerGlassGeo = trackGeo(new THREE.CylinderGeometry(outerR - 0.04, outerR - 0.04, 0.88, swSegs, 1, true));
        const innerGlassGeo = trackGeo(new THREE.CylinderGeometry(innerR + 0.04, innerR + 0.04, 0.88, swSegs, 1, true));
        const railCapOuterGeo = trackGeo(new THREE.TorusGeometry(outerR - 0.04, 0.075, 6, swSegs));
        railCapOuterGeo.rotateX(Math.PI / 2);
        const railCapInnerGeo = trackGeo(new THREE.TorusGeometry(innerR + 0.04, 0.075, 6, swSegs));
        railCapInnerGeo.rotateX(Math.PI / 2);

        const skywalkGlassMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: 0x3b7699,
            roughness: 0.16,
            metalness: 0.32,
            transparent: true,
            opacity: 0.54,
          })
        );

        const outerFascia = new THREE.Mesh(outerFasciaGeo, mats.darkSteel);
        outerFascia.position.y = skywalkY + 0.02;
        const innerFascia = new THREE.Mesh(innerFasciaGeo, mats.darkSteel);
        innerFascia.position.y = skywalkY + 0.02;
        const outerGlass = new THREE.Mesh(outerGlassGeo, skywalkGlassMat);
        outerGlass.position.y = skywalkY + 0.78;
        const innerGlass = new THREE.Mesh(innerGlassGeo, skywalkGlassMat);
        innerGlass.position.y = skywalkY + 0.78;
        const railCapOuter = new THREE.Mesh(railCapOuterGeo, mats.darkSteel);
        railCapOuter.position.y = skywalkY + 1.22;
        const railCapInner = new THREE.Mesh(railCapInnerGeo, mats.darkSteel);
        railCapInner.position.y = skywalkY + 1.22;
        roundGroup.add(outerFascia, innerFascia, outerGlass, innerGlass, railCapOuter, railCapInner);

        // 8 Slender Tapered Architectural Piers with physical colliders + 4 open-frame BTS-style pedestrian access stairs
        const swPierGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.62, skywalkY - 0.25, 10));
        const swPierBaseGeo = trackGeo(new THREE.CylinderGeometry(0.76, 0.84, 0.45, 10));
        const stairLen = Math.hypot(skywalkY, 11.4);
        const stairPitch = Math.atan2(skywalkY, 11.4);
        const stairDeckGeo = trackGeo(new THREE.BoxGeometry(2.3, 0.18, stairLen));
        const stairStringerGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.42, stairLen));
        const stairGlassGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.88, stairLen - 0.4));
        const stairHandrailGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.08, stairLen));
        const stairCanopyGeo = trackGeo(new THREE.BoxGeometry(2.85, 0.1, stairLen * 0.92));
        const stairPostGeo = trackGeo(new THREE.BoxGeometry(0.1, 2.35, 0.1));
        const stairLandGeo = trackGeo(new THREE.BoxGeometry(2.8, 0.28, 2.2));
        const stairSupportGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.3, skywalkY * 0.48, 8));

        for (let p = 0; p < 8; p++) {
          const pAng = ((p + 0.5) / 8) * Math.PI * 2;
          const px = Math.cos(pAng) * skywalkR;
          const pz = Math.sin(pAng) * skywalkR;
          const pier = new THREE.Mesh(swPierGeo, mats.marbleCivic);
          pier.position.set(px, (skywalkY - 0.25) * 0.5, pz);
          const pBase = new THREE.Mesh(swPierBaseGeo, mats.darkSteel);
          pBase.position.set(px, 0.22, pz);
          roundGroup.add(pier, pBase);
          colliders.push({
            minX: px - 0.7,
            maxX: px + 0.7,
            minZ: pz - 0.7,
            maxZ: pz + 0.7,
          });
          if (p % 2 === 0) {
            const stairGrp = new THREE.Group();
            stairGrp.rotation.order = 'YXZ';
            stairGrp.position.set(
              Math.cos(pAng) * (skywalkR + 6.4),
              skywalkY * 0.5,
              Math.sin(pAng) * (skywalkR + 6.4)
            );
            stairGrp.rotation.y = Math.atan2(Math.cos(pAng), Math.sin(pAng));
            stairGrp.rotation.x = stairPitch;

            const deck = new THREE.Mesh(stairDeckGeo, mats.plazaConcrete);
            stairGrp.add(deck);
            const strL = new THREE.Mesh(stairStringerGeo, mats.darkSteel);
            strL.position.set(-1.18, -0.02, 0);
            const strR = new THREE.Mesh(stairStringerGeo, mats.darkSteel);
            strR.position.set(1.18, -0.02, 0);
            stairGrp.add(strL, strR);

            const glsL = new THREE.Mesh(stairGlassGeo, skywalkGlassMat);
            glsL.position.set(-1.18, 0.62, 0);
            const glsR = new THREE.Mesh(stairGlassGeo, skywalkGlassMat);
            glsR.position.set(1.18, 0.62, 0);
            const hrL = new THREE.Mesh(stairHandrailGeo, mats.steelPole);
            hrL.position.set(-1.18, 1.08, 0);
            const hrR = new THREE.Mesh(stairHandrailGeo, mats.steelPole);
            hrR.position.set(1.18, 1.08, 0);
            stairGrp.add(glsL, glsR, hrL, hrR);

            // Overhead Bangkok BTS-style slender canopy roof + posts
            const canopy = new THREE.Mesh(stairCanopyGeo, skywalkGlassMat);
            canopy.position.set(0, 2.38, 0);
            stairGrp.add(canopy);
            for (const sz of [-4.2, 0, 4.2] as const) {
              for (const sx of [-1.18, 1.18] as const) {
                const post = new THREE.Mesh(stairPostGeo, mats.darkSteel);
                post.position.set(sx, 1.2, sz);
                stairGrp.add(post);
              }
            }
            roundGroup.add(stairGrp);

            // Upper landing & mid-span slim steel support pier
            const land = new THREE.Mesh(stairLandGeo, mats.marbleCivic);
            land.position.set(Math.cos(pAng) * (skywalkR + 1.9), skywalkY, Math.sin(pAng) * (skywalkR + 1.9));
            land.rotation.y = Math.atan2(Math.cos(pAng), Math.sin(pAng));
            const sup = new THREE.Mesh(stairSupportGeo, mats.darkSteel);
            sup.position.set(Math.cos(pAng) * (skywalkR + 6.4), skywalkY * 0.24, Math.sin(pAng) * (skywalkR + 6.4));
            roundGroup.add(land, sup);
          }
        }

        const vmPlaceholder: THREE.Object3D[] = [plinth, obeliskCore];
        roundGroup.add(asphaltRing, yellowRing, curbRing, lawn, plinth, obeliskCore);
        // Tag procedural fins/heroes so async GLB swap hides them cleanly without touching the skywalk ring
        roundGroup.children.forEach((ch) => {
          if (ch !== asphaltRing && ch !== yellowRing && ch !== curbRing && ch !== lawn && ch !== plinth && ch !== obeliskCore) {
            if (ch.position.lengthSq() < 12 * 12) vmPlaceholder.push(ch);
          }
        });
        vmPlaceholder.forEach((p) => markSkipBatch(p));
        void assetLibrary.cloneModel('lm_victory_monument', false).then((loaded) => {
          if (!loaded || group.userData.__chunkDisposed || !roundGroup.parent) return;
          const glbVm = normalizeGltfRoot(loaded.root, 37.5, 'height');
          glbVm.position.set(0, 0.2, 0);
          harmonizeStylizedObject(glbVm, { role: 'landmark', heightSpanM: 8, castShadow: !disableChunkShadows });
          vmPlaceholder.forEach((p) => {
            p.visible = false;
          });
          roundGroup.add(glbVm);
          onChunkBuilt?.(glbVm);
        });
        group.add(roundGroup);
      }

      // Architectural Granite Planter Beds with Organic Tropical Shrubs, Royal Palms & Detailed Glass Bus Shelters!
      const planterBaseGeo = trackGeo(new THREE.BoxGeometry(2.35, 0.36, 9.8));
      const planterCapGeo = trackGeo(new THREE.BoxGeometry(2.48, 0.08, 9.94));
      const planterSoilGeo = trackGeo(new THREE.BoxGeometry(2.12, 0.06, 9.52));
      const shrubMoundGeo = trackGeo(buildOrganicShrubGeo());
      const shelterRoofGeo = trackGeo(new THREE.BoxGeometry(2.45, 0.14, 6.4));
      const shelterSoffitGeo = trackGeo(new THREE.BoxGeometry(2.25, 0.05, 6.1));
      const shelterGlassGeo = trackGeo(new THREE.BoxGeometry(0.10, 2.55, 5.8));
      const shelterSideGlassGeo = trackGeo(new THREE.BoxGeometry(1.75, 2.35, 0.10));
      const shelterPostGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 2.8, 8));
      const shelterBenchSeatGeo = trackGeo(new THREE.BoxGeometry(0.54, 0.08, 3.6));
      const shelterBenchLegGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.44, 0.08));
      const adPanelGeo = trackGeo(new THREE.BoxGeometry(0.18, 1.35, 2.25));

      const placeBoulevardFeature = (wx: number, wz: number, yaw: number, isShelter: boolean, adIdx: number) => {
        if (wx < minWorldX + 2 || wx > maxWorldX - 2 || wz < minWorldZ + 2 || wz > maxWorldZ - 2) return;
        const by = getBaseTerrainHeight(wx, wz);
        const lx = wx - x0;
        const lz = wz - z0;

        if (isShelter) {
          const sh = new THREE.Group();
          sh.position.set(lx, by + 0.22, lz);
          sh.rotation.y = yaw;
          const roof = new THREE.Mesh(shelterRoofGeo, mats.darkSteel);
          roof.position.y = 2.86;
          const soffit = new THREE.Mesh(shelterSoffitGeo, mats.timberEaves);
          soffit.position.y = 2.77;
          const backGlass = new THREE.Mesh(shelterGlassGeo, mats.architecturalGlass);
          backGlass.position.set(0.95, 1.44, 0);
          const sideGlass = new THREE.Mesh(shelterSideGlassGeo, mats.architecturalGlass);
          sideGlass.position.set(0.08, 1.38, -2.92);
          const adBoard = new THREE.Mesh(adPanelGeo, mats.billboardMats[adIdx % mats.billboardMats.length]);
          adBoard.position.set(0.84, 1.56, 1.35);
          // Warm timber waiting bench with dark steel supports
          const benchSeat = new THREE.Mesh(shelterBenchSeatGeo, mats.timberEaves);
          benchSeat.position.set(0.42, 0.48, -0.55);
          const benchLegA = new THREE.Mesh(shelterBenchLegGeo, mats.darkSteel);
          benchLegA.position.set(0.42, 0.24, -1.95);
          const benchLegB = new THREE.Mesh(shelterBenchLegGeo, mats.darkSteel);
          benchLegB.position.set(0.42, 0.24, 0.85);
          sh.add(roof, soffit, backGlass, sideGlass, adBoard, benchSeat, benchLegA, benchLegB);
          for (const pz of [-2.85, -0.95, 0.95, 2.85]) {
            const post = new THREE.Mesh(shelterPostGeo, mats.darkSteel);
            post.position.set(0.95, 1.4, pz);
            sh.add(post);
          }
          group.add(sh);
        } else {
          const pl = new THREE.Group();
          pl.position.set(lx, by + 0.22, lz);
          pl.rotation.y = yaw;
          const base = new THREE.Mesh(planterBaseGeo, mats.curbStone);
          base.position.y = 0.18;
          const cap = new THREE.Mesh(planterCapGeo, mats.sidewalkConcrete);
          cap.position.y = 0.38;
          const soil = new THREE.Mesh(planterSoilGeo, mats.trunkBark);
          soil.position.y = 0.41;
          pl.add(base, cap, soil);

          // Organic clustered tropical shrubs along the planter bed (replaces blocky green rectangle!)
          const shrubOffsets: Array<[number, number, number, number, number]> = [
            [-0.24, -3.75, 1.05, 0.72, 1.18],
            [0.26, -2.55, 0.88, 0.60, 1.02],
            [-0.22, -1.35, 0.96, 0.74, 1.08],
            [0.24, 1.35, 0.94, 0.68, 1.05],
            [-0.25, 2.65, 1.04, 0.76, 1.15],
            [0.22, 3.78, 0.86, 0.62, 0.98],
          ];
          for (let s = 0; s < shrubOffsets.length; s++) {
            const [ox, oz, sx, sy, sz] = shrubOffsets[s];
            const bush = new THREE.Mesh(shrubMoundGeo, mats.foliageCanopy);
            bush.position.set(ox, 0.42 + sy * 0.42, oz);
            bush.scale.set(sx, sy, sz);
            bush.rotation.y = s * 1.15;
            pl.add(bush);
          }
          group.add(pl);
          addRoyalPalm(lx, by + 0.56, lz, 0.92 + ((Math.abs(wx + wz) % 17) * 0.012));
        }
      };

      const isNearDriveInLandmark = (wx: number, wz: number) => {
        for (const lm of MEGA_LANDMARKS) {
          const isDriveIn =
            lm.action === 'garage' ||
            lm.action === 'car_dealership' ||
            lm.action === 'gas_station' ||
            lm.action === 'bank';
          if (isDriveIn && Math.abs(wx - lm.x) < 34 && Math.abs(wz - lm.z) < 22) return true;
        }
        return false;
      };

      // North & South approaches along X = ±16.6 (right beside the 24m grand boulevard + 3.2m sidewalk!)
      for (const side of [-1, 1] as const) {
        const bx = side * 16.6;
        for (const signZ of [-1, 1] as const) {
          for (const [zDist, isShelter, shelterIdx] of [
            [66, false, 0],
            [84, true, signZ > 0 ? 1 : 2],
            [102, false, 0],
            [120, false, 0],
          ] as const) {
            const bz = signZ * zDist;
            if (!isNearDriveInLandmark(bx, bz)) {
              placeBoulevardFeature(bx, bz, side === 1 ? 0 : Math.PI, isShelter, shelterIdx);
            }
          }
        }
      }
      // East & West approaches along Z = ±16.6
      for (const side of [-1, 1] as const) {
        const bz = side * 16.6;
        for (const signX of [-1, 1] as const) {
          placeBoulevardFeature(signX * 68, bz, side === 1 ? -Math.PI / 2 : Math.PI / 2, false, 0);
          placeBoulevardFeature(signX * 92, bz, side === 1 ? -Math.PI / 2 : Math.PI / 2, true, signX > 0 ? 0 : 3);
          placeBoulevardFeature(signX * 116, bz, side === 1 ? -Math.PI / 2 : Math.PI / 2, false, 0);
        }
      }
    }

    // 10. Motorway Rest Stops & Landmark Accent Rings
    for (const rs of MOTORWAY_REST_STOPS) {
      if (rs.x < minWorldX || rs.x >= maxWorldX || rs.z < minWorldZ || rs.z >= maxWorldZ) continue;
      const by = getBaseTerrainHeight(rs.x, rs.z);
      const rsGroup = new THREE.Group();
      rsGroup.position.set(rs.x - x0, by, rs.z - z0);
      const padGeo = trackGeo(new THREE.BoxGeometry(56, 0.25, 38));
      const pad = new THREE.Mesh(padGeo, mats.sidewalkConcrete);
      pad.position.y = 0.12;
      const canopyGeo = trackGeo(new THREE.BoxGeometry(26, 0.8, 12));
      const canopy = new THREE.Mesh(canopyGeo, mats.tollSignMat);
      canopy.position.set(0, 5.4, -6);
      const shopGeo = trackGeo(new THREE.BoxGeometry(24, 5.2, 11));
      const shop = new THREE.Mesh(shopGeo, mats.suburbWalls[0]);
      shop.position.set(0, 2.6, 10);
      shop.castShadow = !disableChunkShadows;
      rsGroup.add(pad, canopy, shop);
      group.add(rsGroup);
      colliders.push({ minX: rs.x - 12, maxX: rs.x + 12, minZ: rs.z + 4.5, maxZ: rs.z + 15.5 });
    }

    const landmarkCtx = {
      group,
      x0,
      z0,
      mats,
      isSoftwareGl,
      trackGeo,
      trackMat,
      colliders,
    };

    for (const lm of MEGA_LANDMARKS) {
      if (lm.x < minWorldX || lm.x >= maxWorldX || lm.z < minWorldZ || lm.z >= maxWorldZ) continue;
      buildMegaLandmarkStructure(lm, landmarkCtx);
    }

    // Real-world walk-in residences are rendered cleanly by WalkInHouseManager without duplicate blocking towers!

    // 11. World-Metropolis Varied Architectural Buildings (CBD + Suburbs + Island 4 Highland Town + Island 5 Airport/Circuit District!)
    const rng = hashChunkSeed(cx, cz, 42);
    const inIsland4Town = maxWorldX >= -9_300 && minWorldX <= -7_100 && maxWorldZ >= -1_300 && minWorldZ <= 900;
    const inIsland5District = maxWorldX >= -1_500 && minWorldX <= 700 && (Math.abs(zMid) >= 7_300 && Math.abs(zMid) <= 10_300);
    if (
      chunkBiome === 'cbd' ||
      chunkBiome === 'suburb' ||
      chunkBiome === 'coast' ||
      chunkBiome === 'outer_island' ||
      inIsland4Town ||
      inIsland5District
    ) {
      const cellStep = chunkBiome === 'cbd' ? (Math.hypot(xMid, zMid) < 950 ? 34 : 40) : 74;

      for (let gx = 18; gx < CHUNK_SIZE_M - 14; gx += cellStep) {
        for (let gz = 18; gz < CHUNK_SIZE_M - 14; gz += cellStep) {
          const jx = gx + (rng() - 0.5) * (chunkBiome === 'cbd' ? 3.5 : 6);
          const jz = gz + (rng() - 0.5) * (chunkBiome === 'cbd' ? 3.5 : 6);
          const wx = x0 + jx;
          const wz = z0 + jz;

          // Keep wide scenic open corridors along Outer Ring Motorway, Coastal Highway & Outer Boulevards!
          const distR = Math.hypot(wx, wz);
          const nearOpenMotorway =
            Math.abs(distR - OUTER_RING_MOTORWAY_RADIUS_M) < 78 ||
            Math.abs(distR - COASTAL_LOOP_RADIUS_M) < 95 ||
            (distR > 1_800 && (Math.abs(wx) < 46 || Math.abs(wz) < 46));
          if (nearOpenMotorway) continue;

          // Keep clear of iconic skyline landmarks (Asiatique Ferris Wheel, BANGKOK hillside sign, Port cranes & container yards)
          if (
            Math.hypot(wx - -395, wz - 110) < 34 ||
            Math.hypot(wx - -1180, wz - -1240) < 68 ||
            Math.hypot(wx - -910, wz - 700) < 42 ||
            Math.hypot(wx - -1310, wz - 900) < 42 ||
            Math.hypot(wx - -1100, wz - 700) < 38 ||
            Math.hypot(wx - -910, wz - 900) < 38 ||
            Math.hypot(wx - -1100, wz - 1100) < 38
          ) {
            continue;
          }

          let nearSpecial = false;
          for (const lm of MEGA_LANDMARKS) {
            const pad = lm.action === 'airport' || lm.action === 'racetrack' ? 92 : 12;
            if (Math.hypot(wx - lm.x, wz - lm.z) < lm.radius + pad) {
              nearSpecial = true;
              break;
            }
          }
          for (const hp of MEGA_HOME_PLOTS) {
            if (Math.hypot(wx - hp.x, wz - hp.z) < 34) {
              nearSpecial = true;
              break;
            }
          }
          if (nearSpecial) continue;

          if (chunkBiome === 'cbd') {
            const distCenter = Math.hypot(wx, wz);
            const district = getCityDistrictAt(wx, wz);
            // Keep Touge Hills mostly lush scenic forest with sparse hillside villas
            if (district.id === 'touge_vinewood_hills' && rng() > 0.28) continue;
            if (distCenter > 880 && district.id === 'general_cbd' && rng() > 0.8) continue;

            // Compute nearest CBD avenue edge so building facades always face the road cleanly!
            const nearRoadX = Math.round(wx / CBD_BLOCK_SPACING_M) * CBD_BLOCK_SPACING_M;
            const nearRoadZ = Math.round(wz / CBD_BLOCK_SPACING_M) * CBD_BLOCK_SPACING_M;
            const dxRoad = wx - nearRoadX;
            const dzRoad = wz - nearRoadZ;
            const distToRoadX = Math.abs(dxRoad);
            const distToRoadZ = Math.abs(dzRoad);
            const isStreetwallEdge = Math.min(distToRoadX, distToRoadZ) < 36;
            const roadFacingYaw =
              distToRoadX <= distToRoadZ
                ? dxRoad > 0
                  ? -Math.PI / 2
                  : Math.PI / 2
                : dzRoad > 0
                ? Math.PI
                : 0;

            const isLowRiseZone =
              district.id === 'yaowarat_chinatown' ||
              district.id === 'chao_phraya_waterfront' ||
              district.id === 'touge_vinewood_hills';
            const w = isLowRiseZone ? 16 + rng() * 8 : isStreetwallEdge ? 19 + rng() * 9 : 21 + rng() * 12;
            const d = isLowRiseZone ? 15 + rng() * 7 : isStreetwallEdge ? 16 + rng() * 8 : 20 + rng() * 11;
            if (!canPlaceBuildingFootprint(wx, wz, w * 0.5 + 2.0, d * 0.5 + 2.0, 4.0)) continue;
            const by = getBaseTerrainHeight(wx, wz);
            const islandId = getIslandIdAt(wx, wz);
            const rawBaseH = district.minHeightM + rng() * (district.maxHeightM - district.minHeightM);
            const baseH = Math.max(
              district.minHeightM,
              Math.min(
                district.maxHeightM,
                isStreetwallEdge && district.id === 'siam_victory_core' ? rawBaseH * 0.72 : rawBaseH
              )
            );

            const lotSeed = Math.floor(wx * 0.13 + wz * 0.29 + cx * 31 + cz * 17);
            const isFountainPlaza =
              !isStreetwallEdge &&
              district.id !== 'yaowarat_chinatown' &&
              district.id !== 'industrial_port_yard' &&
              Math.abs(Math.floor(wx * 0.031 + wz * 0.047 + rng() * 9)) % 14 === 0;

            let colHalfW = w * 0.5;
            let colHalfD = d * 0.5;
            let isParkLot = false;

            if (isFountainPlaza) {
              // Central Park Urban Fountain Plaza (open green breathing space in the city!)
              isParkLot = true;
              const bldGroup = new THREE.Group();
              bldGroup.position.set(jx, by, jz);
              const lawnGeo = trackGeo(new THREE.BoxGeometry(w, 0.24, d));
              const lawn = new THREE.Mesh(lawnGeo, mats.parkGrass);
              lawn.position.y = 0.12;
              const basinGeo = trackGeo(new THREE.CylinderGeometry(4.8, 5.2, 0.85, 20));
              const basin = new THREE.Mesh(basinGeo, mats.marbleCivic);
              basin.position.y = 0.52;
              const waterGeo = trackGeo(new THREE.CylinderGeometry(4.2, 4.2, 0.15, 20));
              const water = new THREE.Mesh(waterGeo, mats.fountainWater);
              water.position.y = 0.92;
              const jetGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.55, 3.6, 8));
              const jet = new THREE.Mesh(jetGeo, mats.fountainWater);
              jet.position.y = 2.6;
              bldGroup.add(lawn, basin, water, jet);
              addRoyalPalm(jx - w * 0.34, by + 0.2, jz - d * 0.34, 0.95);
              addRoyalPalm(jx + w * 0.34, by + 0.2, jz + d * 0.34, 1.02);
              if (distCenter < 2600) {
                markSkipBatch(basin);
                markSkipBatch(water);
                markSkipBatch(jet);
                enqueueBuildingInstance(
                  'bld_fountain_plaza',
                  {
                    x: jx,
                    y: by,
                    z: jz,
                    yaw: 0,
                    scaleX: w * 0.94,
                    scaleY: 4.4,
                    scaleZ: d * 0.94,
                  },
                  [basin, water, jet],
                  'unit_box',
                  5
                );
              }
              group.add(bldGroup);
              colHalfW = 5.0;
              colHalfD = 5.0;
            } else {
              // Strictly pick archetype from the district's authentic palette so every neighborhood feels distinct!
              const absSeed = Math.abs(lotSeed);
              let archetype = pickArchitecturalArchetype(lotSeed, 'cbd', islandId, distCenter);
              if (!district.allowedArchetypes.includes(archetype)) {
                archetype = district.allowedArchetypes[absSeed % district.allowedArchetypes.length];
              }
              if (isStreetwallEdge && district.id === 'yaowarat_chinatown') {
                const edgeChoices: Array<typeof archetype> = ['commercial', 'commercial', 'restaurant', 'convenience_store'];
                archetype = edgeChoices[absSeed % edgeChoices.length];
              } else if (isStreetwallEdge && district.id === 'thonglor_luxury' && absSeed % 3 !== 0) {
                const edgeChoices: Array<typeof archetype> = ['restaurant', 'commercial', 'hotel'];
                archetype = edgeChoices[absSeed % edgeChoices.length];
              }
              const yawRad = roadFacingYaw;
              const spec = buildModularBuildingSpec(archetype, w, d, baseH, lotSeed, yawRad);
              let bldGroup: THREE.Group;
              if (detailTier !== 'backdrop_wilderness') {
                bldGroup = new THREE.Group();
                bldGroup.position.set(jx, by, jz);
                const cbdKeyMap: Record<typeof archetype, ModelKey> = {
                  office: absSeed % 2 === 0 ? 'bld_office_glass' : 'bld_office_deco',
                  hotel: 'bld_hotel_tower',
                  apartment: 'bld_condo_highrise',
                  shopping_center: 'bld_shopping_mall',
                  commercial: absSeed % 2 === 0 ? 'bld_shophouse_a' : 'bld_shophouse_b',
                  convenience_store: 'bld_convenience',
                  restaurant: 'bld_restaurant',
                  public_infrastructure: 'bld_civic_hall',
                  industrial: 'bld_warehouse',
                  residential_house: 'bld_tropical_villa',
                };
                const glbKey = cbdKeyMap[archetype];
                const rotFitW = Math.abs(Math.sin(yawRad)) > 0.5 ? spec.depth : spec.width;
                const rotFitD = Math.abs(Math.sin(yawRad)) > 0.5 ? spec.width : spec.depth;
                const targetH = Math.max(district.minHeightM, Math.min(district.maxHeightM, baseH));
                enqueueBuildingInstance(
                  glbKey,
                  {
                    x: jx,
                    y: by,
                    z: jz,
                    yaw: yawRad,
                    scaleX: rotFitW * 0.96,
                    scaleY: targetH,
                    scaleZ: rotFitD * 0.96,
                  },
                  [],
                  'unit_box',
                  5
                );
              } else {
                bldGroup = buildModularBuildingGroup(spec, mats, trackGeo, isSoftwareGl);
                bldGroup.position.set(jx, by, jz);
                group.add(bldGroup);
              }
              colHalfW = spec.collisionProxy.halfW;
              colHalfD = spec.collisionProxy.halfD;
            }

            // District-matched ground apron (eliminates uniform gray concrete wasteland!)
            const plazaPadGeo = trackGeo(new THREE.PlaneGeometry(w + 5.2, d + 5.2));
            scalePlaneUvs(plazaPadGeo, (w + 5.2) / 8, (d + 5.2) / 8);
            plazaPadGeo.rotateX(-Math.PI / 2);
            const padMat =
              isParkLot || district.groundStyle === 'park'
                ? mats.parkGrass
                : district.groundStyle === 'terracotta' || district.groundStyle === 'sandstone'
                ? mats.sidewalkConcrete
                : mats.plazaConcrete;
            const plazaPad = new THREE.Mesh(plazaPadGeo, padMat);
            plazaPad.position.set(jx, by + 0.055, jz);
            plazaPad.receiveShadow = true;
            group.add(plazaPad);

            // Exact tight building footprint collider (ZERO phantom air-gap inflation!)
            colliders.push({
              minX: wx - colHalfW,
              maxX: wx + colHalfW,
              minZ: wz - colHalfD,
              maxZ: wz + colHalfD,
            });
          } else {
            // Suburban / Coastal / Island cohesive Blender GLBs via GPU InstancedMesh
            if (rng() > 0.46) continue;
            const w = 10.5 + rng() * 11.5;
            const d = 9.5 + rng() * 9.5;
            if (!canPlaceBuildingFootprint(wx, wz, w * 0.5 + 4.5, d * 0.5 + 4.5, 9.5)) continue;
            const by = getBaseTerrainHeight(wx, wz);
            const c1 = getBaseTerrainHeight(wx - w * 0.48, wz - d * 0.48);
            const c2 = getBaseTerrainHeight(wx + w * 0.48, wz - d * 0.48);
            const c3 = getBaseTerrainHeight(wx - w * 0.48, wz + d * 0.48);
            const c4 = getBaseTerrainHeight(wx + w * 0.48, wz + d * 0.48);
            const minCornerY = Math.min(by, c1, c2, c3, c4);
            const maxCornerY = Math.max(by, c1, c2, c3, c4);
            const slopeDelta = maxCornerY - minCornerY;
            if (slopeDelta > 4.2) continue;
            const lotSeed = Math.floor(wx * 0.19 + wz * 0.37 + cx * 23 + cz * 11);
            const islandId = getIslandIdAt(wx, wz);
            const archetype = pickArchitecturalArchetype(lotSeed, chunkBiome, islandId, Math.hypot(wx, wz));
            const yawRad = Math.floor(rng() * 4) * (Math.PI / 2);
            const subBaseH = 5.4 + rng() * 5.8;
            const spec = buildModularBuildingSpec(archetype, w, d, subBaseH, lotSeed, yawRad);
            const placeY = slopeDelta > 0.35 ? maxCornerY - 0.15 : by;
            let subGroup: THREE.Group | null = null;

            if (detailTier !== 'backdrop_wilderness') {
              const absSeed = Math.abs(lotSeed);
              const isNorthSuburb = wz < -2_400;
              const isWestThonburi = wx < getChaoPhrayaRiverCenterX(wz);
              const isCoastalSouthEast = wz > 2_400 || wx > 2_400;
              const subKeyMap: Record<typeof archetype, ModelKey> = {
                residential_house: isNorthSuburb
                  ? absSeed % 3 === 0
                    ? 'bld_civic_hall'
                    : absSeed % 3 === 1
                    ? 'bld_tropical_villa'
                    : 'bld_convenience'
                  : isWestThonburi
                  ? absSeed % 3 === 0
                    ? 'bld_shophouse_a'
                    : absSeed % 3 === 1
                    ? 'bld_restaurant'
                    : 'bld_shophouse_b'
                  : isCoastalSouthEast
                  ? absSeed % 3 === 0
                    ? 'bld_tropical_villa'
                    : absSeed % 3 === 1
                    ? 'bld_restaurant'
                    : 'bld_hotel_tower'
                  : absSeed % 2 === 0
                  ? 'bld_tropical_villa'
                  : 'bld_shophouse_b',
                commercial: absSeed % 2 === 0 ? 'bld_shophouse_a' : 'bld_shophouse_b',
                convenience_store: 'bld_convenience',
                restaurant: 'bld_restaurant',
                industrial: 'bld_warehouse',
                apartment: 'bld_condo_highrise',
                public_infrastructure: 'bld_civic_hall',
                office: 'bld_office_deco',
                hotel: 'bld_hotel_tower',
                shopping_center: 'bld_shopping_mall',
              };
              const cc0Key = subKeyMap[archetype];
              const fitDim = Math.max(w, d) * 0.94;
              const aspectX = 0.88 + ((absSeed * 17) % 27) / 100;
              const aspectY = 0.9 + ((absSeed * 29) % 24) / 100;
              const aspectZ = 0.88 + ((absSeed * 43) % 27) / 100;
              enqueueBuildingInstance(
                cc0Key,
                {
                  x: jx,
                  y: placeY,
                  z: jz,
                  yaw: yawRad,
                  scaleX: fitDim * aspectX,
                  scaleY: fitDim * aspectY,
                  scaleZ: fitDim * aspectZ,
                },
                [],
                'unit_length',
                5
              );
            } else {
              subGroup = buildModularBuildingGroup(spec, mats, trackGeo, isSoftwareGl);
              subGroup.position.set(jx, placeY, jz);
            }

            if (slopeDelta > 0.35) {
              // Solid stone/concrete hillside retaining plinth so mountain houses NEVER float on slopes
              const plinthH = slopeDelta + 1.8;
              const plinth = new THREE.Mesh(
                trackGeo(new THREE.BoxGeometry(w + 2.2, plinthH, d + 2.2)),
                mats.concreteWalls[0]
              );
              plinth.position.set(jx, placeY - plinthH * 0.5 + 0.08, jz);
              plinth.rotation.y = yawRad;
              plinth.receiveShadow = true;
              group.add(plinth);
              if (subGroup) group.add(subGroup);
            } else {
              const isGardenYard = archetype === 'residential_house' || archetype === 'restaurant';
              const yardApronGeo = trackGeo(new THREE.PlaneGeometry(w + 5, d + 5.5));
              scalePlaneUvs(yardApronGeo, 3, 3);
              yardApronGeo.rotateX(-Math.PI / 2);
              const yardApron = new THREE.Mesh(
                yardApronGeo,
                isGardenYard ? mats.parkGrass : mats.plazaConcrete
              );
              yardApron.position.set(jx, by + 0.045, jz);
              yardApron.receiveShadow = true;
              group.add(yardApron);
              if (subGroup) group.add(subGroup);
            }
            colliders.push({
              minX: wx - spec.collisionProxy.halfW,
              maxX: wx + spec.collisionProxy.halfW,
              minZ: wz - spec.collisionProxy.halfD,
              maxZ: wz + spec.collisionProxy.halfD,
            });
          }
        }
      }
    }

    // 11B. Landscaped Urban Pocket Parks, Granite Planters & Outdoor Cafe Courtyards (primitive box-cars REMOVED!)
    if (chunkBiome === 'cbd' || inIsland4Town || inIsland5District) {
      for (let bx = 26; bx <= CHUNK_SIZE_M - 26; bx += 38) {
        for (let bz = 26; bz <= CHUNK_SIZE_M - 26; bz += 38) {
          const wx = x0 + bx;
          const wz = z0 + bz;
          if (!canPlaceBuildingFootprint(wx, wz, 13, 13, 3.5)) continue;
          let hitsBld = false;
          for (const c of colliders) {
            if (wx >= c.minX - 5 && wx <= c.maxX + 5 && wz >= c.minZ - 5 && wz <= c.maxZ + 5) {
              hitsBld = true;
              break;
            }
          }
          if (hitsBld) continue;
          let hitsHomeOrLandmark = false;
          for (const hp of MEGA_HOME_PLOTS) {
            if (Math.hypot(wx - hp.x, wz - hp.z) < Math.max(hp.plotHalfW, hp.plotHalfD) + 18) {
              hitsHomeOrLandmark = true;
              break;
            }
          }
          if (!hitsHomeOrLandmark) {
            for (const lm of MEGA_LANDMARKS) {
              const pad = lm.action === 'airport' || lm.action === 'racetrack' ? 92 : 20;
              if (Math.hypot(wx - lm.x, wz - lm.z) < lm.radius + pad) {
                hitsHomeOrLandmark = true;
                break;
              }
            }
          }
          if (hitsHomeOrLandmark) continue;
          const by = getBaseTerrainHeight(wx, wz);
          if (by < 0.0) continue;

          const lotRoll = Math.abs(Math.floor(wx * 0.17 + wz * 0.29)) % 3;
          if (lotRoll === 0 || lotRoll === 1) {
            // Lush Tropical Pocket Park Lawn + Stone Curb Border + Royal Palms
            const parkPadGeo = trackGeo(new THREE.PlaneGeometry(24, 24));
            scalePlaneUvs(parkPadGeo, 3, 3);
            parkPadGeo.rotateX(-Math.PI / 2);
            const parkPad = new THREE.Mesh(parkPadGeo, mats.parkGrass);
            parkPad.position.set(bx, by + 0.08, bz);
            parkPad.receiveShadow = true;
            group.add(parkPad);
            const curbNSGeo = trackGeo(new THREE.BoxGeometry(24.8, 0.22, 0.42));
            const curbEWGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.22, 24.0));
            for (const s of [-1, 1] as const) {
              const cNS = new THREE.Mesh(curbNSGeo, mats.curbStone);
              cNS.position.set(bx, by + 0.11, bz + s * 12.2);
              const cEW = new THREE.Mesh(curbEWGeo, mats.curbStone);
              cEW.position.set(bx + s * 12.2, by + 0.11, bz);
              group.add(cNS, cEW);
            }
            addRoyalPalm(bx - 5.5, by + 0.08, bz - 5.5, 0.94);
            addRoyalPalm(bx + 5.5, by + 0.08, bz + 5.5, 1.04);
          } else {
            // Dark Slate Architectural Courtyard + Shaded Cafe Terrace + Raised Green Planters
            const concGeo = trackGeo(new THREE.PlaneGeometry(24, 24));
            scalePlaneUvs(concGeo, 4, 4);
            concGeo.rotateX(-Math.PI / 2);
            const concPad = new THREE.Mesh(concGeo, mats.plazaConcrete);
            concPad.position.set(bx, by + 0.06, bz);
            concPad.receiveShadow = true;
            group.add(concPad);

            const cafeMat = mats.awningMats[(lotRoll + 1) % mats.awningMats.length];
            const tblTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.72, 0.72, 0.06, 10)), mats.marbleCivic);
            tblTop.position.set(bx - 4.0, by + 0.82, bz - 3.4);
            const tblStem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.06, 2.35, 6)), mats.darkSteel);
            tblStem.position.set(bx - 4.0, by + 1.25, bz - 3.4);
            const umb = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.62, 0.56, 8)), cafeMat);
            umb.position.set(bx - 4.0, by + 2.48, bz - 3.4);
            const planter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.8, 0.58, 2.2)), mats.curbStone);
            planter.position.set(bx + 3.2, by + 0.32, bz + 3.8);
            const hedge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.2, 0.72, 1.7)), mats.parkGrass);
            hedge.position.set(bx + 3.2, by + 0.72, bz + 3.8);
            group.add(tblTop, tblStem, umb, planter, hedge);
            addRoyalPalm(bx + 5.8, by + 0.56, bz + 3.8, 0.86);
          }
        }
      }
    }

    // 11C. Chao Phraya Riverfront Waterfront Promenade Parks, Stone Balustrades & Palm Boulevards
    if (nearWaterway && Math.abs(xMid + 530) < 520 && Math.abs(zMid) <= CBD_HALF_EXTENT_M + 200) {
      for (let wz = minWorldZ + 14; wz <= maxWorldZ - 14; wz += 24) {
        const rCx = getChaoPhrayaRiverCenterX(wz);
        const rHw = getChaoPhrayaRiverHalfWidth(wz);
        for (const side of [-1, 1] as const) {
          const walkWx = rCx + side * (rHw + 7.5);
          if (walkWx < minWorldX + 4 || walkWx > maxWorldX - 4) continue;
          const qWalk = queryMegaRoadField(walkWx, wz, 0);
          if (qWalk.onRoad || qWalk.surfaceType === 'water') continue;

          const lx = walkWx - x0;
          const lz = wz - z0;
          const walkGeo = trackGeo(new THREE.PlaneGeometry(11, 23));
          scalePlaneUvs(walkGeo, 2, 4);
          walkGeo.rotateX(-Math.PI / 2);
          const walkMesh = new THREE.Mesh(walkGeo, mats.sidewalkConcrete);
          walkMesh.position.set(lx, 0.065, lz);
          walkMesh.receiveShadow = true;

          const paraWx = walkWx - side * 5.2;
          const curbParapet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 0.65, 23)), mats.curbStone);
          curbParapet.position.set(paraWx - x0, 0.34, lz);
          group.add(walkMesh, curbParapet);
          colliders.push({
            minX: paraWx - 0.35,
            maxX: paraWx + 0.35,
            minZ: wz - 11.5,
            maxZ: wz + 11.5,
          });

          const parkWx = rCx + side * (rHw + 21);
          if (parkWx > minWorldX + 10 && parkWx < maxWorldX - 10) {
            const qPark = queryMegaRoadField(parkWx, wz, 0);
            let hitsBld = false;
            for (const c of colliders) {
              if (parkWx >= c.minX - 6 && parkWx <= c.maxX + 6 && wz >= c.minZ - 6 && wz <= c.maxZ + 6) {
                hitsBld = true;
                break;
              }
            }
            if (!qPark.onRoad && qPark.distToAsphaltEdge > 5.5 && !hitsBld) {
              let hitsHome = false;
              for (const hp of MEGA_HOME_PLOTS) {
                if (Math.hypot(parkWx - hp.x, wz - hp.z) < Math.max(hp.plotHalfW, hp.plotHalfD) + 14) {
                  hitsHome = true;
                  break;
                }
              }
              if (hitsHome) continue;
              const lawnGeo = trackGeo(new THREE.PlaneGeometry(14, 22));
              scalePlaneUvs(lawnGeo, 2, 3);
              lawnGeo.rotateX(-Math.PI / 2);
              const lawn = new THREE.Mesh(lawnGeo, mats.parkGrass);
              lawn.position.set(parkWx - x0, 0.072, lz);
              lawn.receiveShadow = true;
              group.add(lawn);
              if (Math.abs(Math.floor(wz / 24)) % 2 === 0) {
                addRoyalPalm(parkWx - x0, 0.08, lz, 0.94);
              }
            }
          }
        }
      }
    }

    // 12. Road-First Validated Roadside Streetlamps & Multi-Part Sculpted Trees
    const treePositions: Array<{ x: number; y: number; z: number; scale: number; tint: number }> = [];
    const lampPositions: Array<{ x: number; y: number; z: number; yaw: number }> = [];

    const treeAttempts =
      detailTier === 'backdrop_wilderness'
        ? chunkBiome === 'ocean'
          ? 0
          : 14
        : chunkBiome === 'cbd'
        ? 42
        : chunkBiome === 'ocean'
        ? 0
        : 72;
    for (let i = 0; i < treeAttempts; i++) {
      const lx = 8 + rng() * (CHUNK_SIZE_M - 16);
      const lz = 8 + rng() * (CHUNK_SIZE_M - 16);
      const wx = x0 + lx;
      const wz = z0 + lz;
      // Keep the hero Victory Monument CBD avenue clear for real branching ez-tree shade trees
      if (Math.abs(wx) < 26 && Math.abs(wz) < 200) continue;
      if (!canPlaceRoadsideProp(wx, wz, 'tree')) continue;
      let insideBld = false;
      for (const c of colliders) {
        if (wx >= c.minX - 2.0 && wx <= c.maxX + 2.0 && wz >= c.minZ - 2.0 && wz <= c.maxZ + 2.0) {
          insideBld = true;
          break;
        }
      }
      if (!insideBld) {
        for (const lm of MEGA_LANDMARKS) {
          const pad = lm.action === 'airport' || lm.action === 'racetrack' ? 95 : 14;
          if (Math.hypot(wx - lm.x, wz - lm.z) < lm.radius + pad) {
            insideBld = true;
            break;
          }
        }
      }
      if (!insideBld) {
        for (const hp of MEGA_HOME_PLOTS) {
          if (Math.hypot(wx - hp.x, wz - hp.z) < Math.max(hp.plotHalfW, hp.plotHalfD) + 10) {
            insideBld = true;
            break;
          }
        }
      }
      if (insideBld) continue;
      const by = getBaseTerrainHeight(wx, wz);
      if (by < 0.0) continue;
      treePositions.push({
        x: lx,
        y: by,
        z: lz,
        scale: 0.85 + rng() * 0.42,
        tint: 0.86 + rng() * 0.28,
      });
    }

    if (chunkBiome === 'cbd' || chunkBiome === 'suburb') {
      const spacing = chunkBiome === 'cbd' ? CBD_BLOCK_SPACING_M : SUBURB_BLOCK_SPACING_M;
      const roadHalf = chunkBiome === 'cbd' ? 10 : 7.2;
      const startLine = Math.ceil(minWorldX / spacing) * spacing;
      for (let rx = startLine; rx <= maxWorldX; rx += spacing) {
        const effHalf = rx === 0 ? 12 : roadHalf;
        for (let wz = minWorldZ + 28; wz < maxWorldZ - 20; wz += 44) {
          for (const side of [-1, 1] as const) {
            const wx = rx + side * (effHalf + 2.2);
            if (wx < minWorldX + 2 || wx > maxWorldX - 2) continue;
            if (!canPlaceRoadsideProp(wx, wz, 'lamp')) continue;
            lampPositions.push({
              x: wx - x0,
              y: getBaseTerrainHeight(wx, wz),
              z: wz - z0,
              yaw: side === 1 ? Math.PI : 0,
            });
          }
        }
      }
    }

    if (treePositions.length > 0) {
      const n = treePositions.length;
      const treeMatsArr = new Float32Array(n * 16);
      for (let i = 0; i < n; i++) {
        const tp = treePositions[i];
        dummy.position.set(x0 + tp.x, tp.y, z0 + tp.z);
        dummy.rotation.set(0, (i * 1.7) % (Math.PI * 2), 0);
        dummy.scale.setScalar(tp.scale);
        dummy.updateMatrix();
        treeMatsArr.set(dummy.matrix.elements, i * 16);
      }
      worldInstancePool.registerChunkBucket(
        key,
        'proc_tree_trunks',
        { geometry: sharedTrunkGeo, material: mats.trunkBark, castShadow: !disableChunkShadows, receiveShadow: true },
        treeMatsArr,
        n,
        initialVisible
      );
      worldInstancePool.registerChunkBucket(
        key,
        'proc_tree_crowns',
        { geometry: sharedCanopyMergedGeo, material: pooledCanopyMat, castShadow: !disableChunkShadows, receiveShadow: true },
        treeMatsArr,
        n,
        initialVisible
      );
    }

    if (lampPositions.length > 0) {
      const n = lampPositions.length;
      const lampMatsArr = new Float32Array(n * 16);
      for (let i = 0; i < n; i++) {
        const lp = lampPositions[i];
        dummy.position.set(x0 + lp.x, lp.y, z0 + lp.z);
        dummy.rotation.set(0, lp.yaw, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        lampMatsArr.set(dummy.matrix.elements, i * 16);
      }
      worldInstancePool.registerChunkBucket(
        key,
        'proc_lamp_structure',
        { geometry: sharedLampStructureGeo, material: mats.steelPole, castShadow: false, receiveShadow: false },
        lampMatsArr,
        n,
        initialVisible
      );
      worldInstancePool.registerChunkBucket(
        key,
        'proc_lamp_bulbs',
        { geometry: sharedBulbGeo, material: mats.lampBulb, castShadow: false, receiveShadow: false },
        lampMatsArr,
        n,
        initialVisible
      );
    }

    // 13. Rich Roadside Streetscape Props (Thai Street Stalls, Safety Bollards, Trash Bins, Benches, Planters & Beach Umbrellas!)
    if (
      detailTier !== 'backdrop_wilderness' &&
      (chunkBiome === 'cbd' || chunkBiome === 'suburb' || inIsland4Town || inIsland5District)
    ) {
      const spacing = chunkBiome === 'cbd' || inIsland4Town || inIsland5District ? CBD_BLOCK_SPACING_M : SUBURB_BLOCK_SPACING_M;
      const roadHalf = chunkBiome === 'cbd' ? 10 : inIsland4Town ? 8.2 : inIsland5District ? 9.0 : 7.2;
      const bollardPts: Array<{ x: number; y: number; z: number }> = [];
      const binPts: Array<{ x: number; y: number; z: number }> = [];
      const stallPts: Array<{ x: number; y: number; z: number; yaw: number; colorIdx: number }> = [];

      const startLineX = Math.ceil(minWorldX / spacing) * spacing;
      for (let rx = startLineX; rx <= maxWorldX; rx += spacing) {
        const effHalf = rx === 0 ? 12 : roadHalf;
        for (let wz = minWorldZ + 20; wz < maxWorldZ - 16; wz += 24) {
          for (const side of [-1, 1] as const) {
            const wx = rx + side * (effHalf + 2.45);
            if (wx < minWorldX + 2 || wx > maxWorldX - 2) continue;
            if (!canPlaceRoadsideProp(wx, wz, 'lamp')) continue;
            let inSpecialZone = false;
            for (const lm of MEGA_LANDMARKS) {
              const pad =
                lm.action === 'airport' || lm.action === 'racetrack'
                  ? 95
                  : lm.action === 'garage' || lm.action === 'car_dealership' || lm.action === 'gas_station' || lm.action === 'bank'
                  ? 14
                  : 4;
              if (Math.hypot(wx - lm.x, wz - lm.z) < lm.radius + pad) {
                inSpecialZone = true;
                break;
              }
            }
            if (!inSpecialZone) {
              for (const hp of MEGA_HOME_PLOTS) {
                if (Math.hypot(wx - hp.x, wz - hp.z) < Math.max(hp.plotHalfW, hp.plotHalfD) + 8) {
                  inSpecialZone = true;
                  break;
                }
              }
            }
            if (inSpecialZone) continue;
            const by = Math.max(0, getBaseTerrainHeight(wx, wz));
            const hVal = Math.abs(Math.floor(wx * 13 + wz * 29)) % 6;
            if (hVal === 0 || hVal === 3) {
              bollardPts.push({ x: wx - x0, y: by + 0.22, z: wz - z0 });
            } else if (hVal === 1) {
              binPts.push({ x: wx - x0, y: by + 0.22, z: wz - z0 });
            } else if (hVal === 2 && stallPts.length < 18) {
              const stallWx = rx + side * (effHalf + 4.2);
              if (stallWx > minWorldX + 3 && stallWx < maxWorldX - 3 && canPlaceRoadsideProp(stallWx, wz, 'tree')) {
                let blocked = false;
                for (const c of colliders) {
                  if (stallWx >= c.minX - 2.2 && stallWx <= c.maxX + 2.2 && wz >= c.minZ - 2.2 && wz <= c.maxZ + 2.2) {
                    blocked = true;
                    break;
                  }
                }
                if (!blocked) {
                  stallPts.push({
                    x: stallWx - x0,
                    y: by + 0.22,
                    z: wz - z0,
                    yaw: side === 1 ? -Math.PI / 2 : Math.PI / 2,
                    colorIdx: Math.abs(Math.floor(wz)) % mats.awningMats.length,
                  });
                }
              }
            }
          }
        }
      }

      if (bollardPts.length > 0) {
        const n = bollardPts.length;
        const bolArr = new Float32Array(n * 16);
        for (let i = 0; i < n; i++) {
          const p = bollardPts[i];
          dummy.position.set(x0 + p.x, p.y, z0 + p.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          bolArr.set(dummy.matrix.elements, i * 16);
        }
        worldInstancePool.registerChunkBucket(
          key,
          'proc_road_bollards',
          { geometry: sharedRoadBollardGeo, material: mats.goldAccent, castShadow: false, receiveShadow: true },
          bolArr,
          n,
          initialVisible
        );
      }

      if (binPts.length > 0) {
        const n = binPts.length;
        const binArr = new Float32Array(n * 16);
        for (let i = 0; i < n; i++) {
          const p = binPts[i];
          dummy.position.set(x0 + p.x, p.y, z0 + p.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          binArr.set(dummy.matrix.elements, i * 16);
        }
        worldInstancePool.registerChunkBucket(
          key,
          'proc_road_bins',
          { geometry: sharedRoadBinGeo, material: mats.darkSteel, castShadow: false, receiveShadow: true },
          binArr,
          n,
          initialVisible
        );
      }

      // Thai Street Food Stalls & Umbrella Kiosks
      const stallCounterGeo = trackGeo(new THREE.BoxGeometry(2.4, 0.92, 1.05));
      const stallPoleGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 2.35, 6));
      const stallCanopyGeo = trackGeo(new THREE.ConeGeometry(1.85, 0.72, 6));
      for (const sp of stallPts) {
        const stall = new THREE.Group();
        stall.position.set(sp.x, sp.y, sp.z);
        stall.rotation.y = sp.yaw;
        const counter = new THREE.Mesh(stallCounterGeo, mats.timberEaves);
        counter.position.y = 0.46;
        const pole = new THREE.Mesh(stallPoleGeo, mats.steelPole);
        pole.position.y = 1.18;
        const canopy = new THREE.Mesh(stallCanopyGeo, mats.awningMats[sp.colorIdx]);
        canopy.position.y = 2.48;
        stall.add(counter, pole, canopy);
        group.add(stall);
      }

      // Teak Benches & Planter Boxes
      const benchSeatGeo = trackGeo(new THREE.BoxGeometry(1.75, 0.08, 0.56));
      const benchBackGeo = trackGeo(new THREE.BoxGeometry(1.75, 0.44, 0.07));
      const benchLegGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.46, 0.52));
      const planterBoxGeo = trackGeo(new THREE.BoxGeometry(1.4, 0.52, 0.9));
      const planterShrubGeo = trackGeo(new THREE.IcosahedronGeometry(0.55, 0));

      for (let idx = 0; idx < 22; idx++) {
        const lx = 14 + rng() * (CHUNK_SIZE_M - 28);
        const lz = 14 + rng() * (CHUNK_SIZE_M - 28);
        const wx = x0 + lx;
        const wz = z0 + lz;
        if (!canPlaceRoadsideProp(wx, wz, 'tree')) continue;
        let blocked = false;
        for (const c of colliders) {
          if (wx >= c.minX - 1.8 && wx <= c.maxX + 1.8 && wz >= c.minZ - 1.8 && wz <= c.maxZ + 1.8) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;
        const by = getBaseTerrainHeight(wx, wz);
        if (by < 0.0) continue;

        if (idx % 2 === 0) {
          const bench = new THREE.Group();
          bench.position.set(lx, by + 0.14, lz);
          bench.rotation.y = Math.floor(rng() * 4) * (Math.PI / 2);
          const seat = new THREE.Mesh(benchSeatGeo, mats.timberEaves);
          seat.position.y = 0.45;
          const back = new THREE.Mesh(benchBackGeo, mats.timberEaves);
          back.position.set(0, 0.72, -0.24);
          back.rotation.x = -0.14;
          const legL = new THREE.Mesh(benchLegGeo, mats.darkSteel);
          legL.position.set(-0.72, 0.23, 0);
          const legR = new THREE.Mesh(benchLegGeo, mats.darkSteel);
          legR.position.set(0.72, 0.23, 0);
          bench.add(seat, back, legL, legR);
          group.add(bench);
        } else {
          const planter = new THREE.Group();
          planter.position.set(lx, by + 0.14, lz);
          const box = new THREE.Mesh(planterBoxGeo, mats.sidewalkConcrete);
          box.position.y = 0.26;
          const shrubA = new THREE.Mesh(planterShrubGeo, mats.foliageCanopy);
          shrubA.position.set(-0.3, 0.68, 0);
          const shrubB = new THREE.Mesh(planterShrubGeo, mats.palmFrond);
          shrubB.position.set(0.32, 0.74, 0.05);
          shrubB.scale.setScalar(0.82);
          planter.add(box, shrubA, shrubB);
          group.add(planter);
        }
      }
    }

    // Emit collected Royal Palms into cross-chunk WorldInstancePool (4 draw calls TOTAL across the whole world!)
    if (palmPlacements.length > 0) {
      const np = palmPlacements.length;
      const pTrunkArr = new Float32Array(np * 16);
      const pShaftArr = new Float32Array(np * 16);
      const pCrownArr = new Float32Array(np * 16);
      for (let i = 0; i < np; i++) {
        const pp = palmPlacements[i];
        const sinY = Math.sin(pp.yaw);
        const cosY = Math.cos(pp.yaw);
        const tipWx = x0 + pp.lx + PALM_TIP_X * cosY + PALM_TIP_Z * sinY;
        const tipWz = z0 + pp.lz - PALM_TIP_X * sinY + PALM_TIP_Z * cosY;
        const topY = pp.by + (PALM_TRUNK_HEIGHT - 0.12) * pp.heightScale;

        dummy.position.set(x0 + pp.lx, pp.by, z0 + pp.lz);
        dummy.rotation.set(0, pp.yaw, 0);
        dummy.scale.set(1, pp.heightScale, 1);
        dummy.updateMatrix();
        pTrunkArr.set(dummy.matrix.elements, i * 16);

        dummy.position.set(tipWx, topY - 0.24, tipWz);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pShaftArr.set(dummy.matrix.elements, i * 16);

        dummy.position.set(tipWx, topY, tipWz);
        dummy.updateMatrix();
        pCrownArr.set(dummy.matrix.elements, i * 16);
      }
      worldInstancePool.registerChunkBucket(
        key,
        'proc_palm_trunks',
        { geometry: sharedPalmTrunkGeo, material: mats.trunkBark, castShadow: !disableChunkShadows, receiveShadow: true },
        pTrunkArr,
        np,
        initialVisible
      );
      worldInstancePool.registerChunkBucket(
        key,
        'proc_palm_shafts',
        { geometry: sharedPalmCrownShaftGeo, material: pooledCanopyMat, castShadow: false, receiveShadow: true },
        pShaftArr,
        np,
        initialVisible
      );
      worldInstancePool.registerChunkBucket(
        key,
        'proc_palm_nuts',
        { geometry: sharedPalmCoconutsMergedGeo, material: mats.trunkBark, castShadow: false, receiveShadow: false },
        pCrownArr,
        np,
        initialVisible
      );
      worldInstancePool.registerChunkBucket(
        key,
        'proc_palm_fronds',
        { geometry: sharedPalmFrondsMergedGeo, material: mats.palmFrond, castShadow: false, receiveShadow: true },
        pCrownArr,
        np,
        initialVisible
      );
    }

    // Handcrafted Phase 2 curved spline roads (Chao Phraya S-Curve, 8-bend Touge Pass), Thai curbs, crosswalks, gantries & neon arches
    if (detailTier !== 'backdrop_wilderness') {
      attachHandcraftedRoadsAndDistrictsToChunk({
        cx,
        cz,
        x0,
        z0,
        group,
        mats,
        trackGeo,
        trackMat,
        isSoftwareGl,
      });
    }

    // Batch all static chunk meshes by material into ~15 merged draw calls, then place chunk at world (x0, 0, z0)!
    batchStaticChunkMeshes(group, trackGeo);
    // Immediately free replaced chunk-local source geometries that are no longer referenced by any mesh in the chunk
    const referencedGeos = new Set<THREE.BufferGeometry>();
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry) {
        referencedGeos.add(mesh.geometry);
      }
    });
    const keptGeos: THREE.BufferGeometry[] = [];
    for (const g of geometries) {
      if (referencedGeos.has(g)) {
        keptGeos.push(g);
      } else {
        g.dispose();
      }
    }
    geometries.length = 0;
    for (const g of keptGeos) geometries.push(g);

    group.position.set(x0, 0, z0);
    freezeStaticSubtree(group);

    // Flush queued GLB buildings into cross-chunk WorldInstancePool (massive draw-call drop across ALL chunks!)
    if (pendingBuildingInstances.size > 0) {
      for (const [modelKey, items] of pendingBuildingInstances.entries()) {
        if (items.length === 0) continue;
        const fitMode = items[0].fitMode;
        const heightSpanM = 5;
        const placements = items.map((it) => it.placement);
        const proxyItems: GlbInstancePlacement[] = [];
        for (let i = 0; i < items.length; i++) {
          if (items[i].placeholder.length === 0) {
            proxyItems.push(items[i].placement);
          }
        }
        const proxyPoolKey = `bld_proxy_${modelKey}`;
        if (proxyItems.length > 0) {
          const proxyArr = new Float32Array(proxyItems.length * 16);
          for (let i = 0; i < proxyItems.length; i++) {
            const p = proxyItems[i];
            dummy.position.set(x0 + p.x, p.y, z0 + p.z);
            dummy.rotation.set(0, p.yaw, 0);
            dummy.scale.set(p.scaleX * 0.94, p.scaleY, p.scaleZ * 0.94);
            dummy.updateMatrix();
            proxyArr.set(dummy.matrix.elements, i * 16);
          }
          worldInstancePool.registerChunkBucket(
            key,
            proxyPoolKey,
            {
              geometry: SHARED_BUILDING_PROXY_GEO,
              material: mats.concreteWalls[0],
              castShadow: false,
              receiveShadow: true,
            },
            proxyArr,
            proxyItems.length,
            initialVisible
          );
        }
        const tplOpts = {
          role: 'building' as const,
          fitMode,
          heightSpanM,
          castShadow: !disableChunkShadows,
          receiveShadow: true,
        };
        void loadGlbInstancedParts(modelKey, tplOpts).then((parts) => {
          if (group.userData.__chunkDisposed || !group.parent) return;
          if (!parts || parts.length === 0) return;
          if (proxyItems.length > 0) {
            worldInstancePool.removeChunkBucket(key, proxyPoolKey);
          }
          for (let i = 0; i < items.length; i++) {
            const ph = items[i].placeholder;
            for (let j = 0; j < ph.length; j++) {
              const node = ph[j];
              const parent = node.parent;
              node.visible = false;
              parent?.remove(node);
              // Prune empty bldGroup/subGroup wrapper so scene graph stays lean
              if (parent && parent !== group && parent.children.length === 0 && !parent.userData.dynamic) {
                parent.parent?.remove(parent);
              }
            }
          }
          const isVisNow = group.visible;
          for (let pi = 0; pi < parts.length; pi++) {
            const part = parts[pi];
            const matArr = packGlbPartWorldMatrices(part, placements, x0, z0);
            worldInstancePool.registerChunkBucket(
              key,
              `bld_${modelKey}_${fitMode}_h5_p${pi}`,
              {
                geometry: part.geometry,
                material: part.material,
                castShadow: part.castShadow,
                receiveShadow: part.receiveShadow,
              },
              matArr,
              placements.length,
              isVisNow
            );
          }
        });
      }
    }

    worldRoot.add(group);
    onChunkBuilt?.(group);
    // Asynchronously enrich urban boulevards & plazas with pooled alpha-card trees + street props
    const needsFoliageAttach = detailTier !== 'backdrop_wilderness' && deferFoliage;
    if (detailTier !== 'backdrop_wilderness' && !deferFoliage) {
      attachRealisticFoliageAndPropsToChunk({
        cx,
        cz,
        x0,
        z0,
        group,
        colliders,
        isSoftwareGl,
        disableShadows: disableChunkShadows,
        onAdded: (added) => onChunkBuilt?.(added),
        precomputedCandidates: precomputedFoliage,
        instancePool: worldInstancePool,
        chunkKey: key,
        isChunkVisible: () => Boolean(group.parent && group.visible),
      });
    }
    return {
      key,
      cx,
      cz,
      group,
      geometries,
      materials,
      colliders,
      tollGates,
      needsFoliageAttach,
      precomputedFoliage,
    };
  }

  function disposeChunk(chunk: StreamedChunk) {
    chunk.group.userData.__chunkDisposed = true;
    worldInstancePool.removeChunk(chunk.key);
    worldRoot.remove(chunk.group);
    for (const g of chunk.geometries) g.dispose();
    for (const m of chunk.materials) m.dispose();
  }

  return {
    worldRoot,
    getOrigin: () => ({ x: originX, z: originZ }),
    update: (dt, nowSec, playerWorldX, playerWorldZ, isNight, signalGreenNS, signalYellow, driveMotion) => {
      const updateT0 = typeof performance !== 'undefined' ? performance.now() : 0;
      if (Math.hypot(playerWorldX - originX, playerWorldZ - originZ) > 1500) {
        originX = Math.round(playerWorldX / CHUNK_SIZE_M) * CHUNK_SIZE_M;
        originZ = Math.round(playerWorldZ / CHUNK_SIZE_M) * CHUNK_SIZE_M;
      }
      if (originX !== lastAppliedOriginX || originZ !== lastAppliedOriginZ) {
        lastAppliedOriginX = originX;
        lastAppliedOriginZ = originZ;
        worldRoot.position.set(-originX, 0, -originZ);
        worldRoot.updateMatrix();
      }
      oceanMesh.position.set(playerWorldX - originX, -0.75, playerWorldZ - originZ);

      // Step realistic articulated BTS Skytrain simulation along X = 600 CBD viaduct (cull mesh >420m)
      btsLiveSim.step(dt);
      const btsDist = Math.hypot(playerWorldX - BTS_SKYTRAIN_CORRIDOR.x, playerWorldZ - btsLiveSim.z);
      btsLiveRig.group.visible = btsDist < 420;
      if (btsLiveRig.group.visible) {
        btsLiveRig.group.position.set(
          BTS_SKYTRAIN_CORRIDOR.x,
          BTS_SKYTRAIN_CORRIDOR.deckY + 0.96,
          btsLiveSim.z
        );
        btsLiveRig.applyDoorOpen(btsLiveSim.doorOpen);
        btsLiveRig.setLightsForPhase(btsLiveSim.phase, 1);
        btsLiveRig.updatePassengerFlow(btsLiveSim.doorOpen, nowSec);
      }

      // Signal lenses cycle cleanly while lampBulb is smoothly modulated by threeScene.ts nightFactor
      mats.signalGreen.emissiveIntensity = signalGreenNS && !signalYellow ? 2.2 : 0.08;
      mats.signalYellow.emissiveIntensity = signalYellow ? 2.2 : 0.08;
      mats.signalRed.emissiveIntensity = !signalGreenNS && !signalYellow ? 2.2 : 0.08;

      // Track smoothed driving velocity to prefetch upcoming highway chunks BEFORE arrival!
      if (hasLastPlayerPos && dt > 0.001 && dt < 0.25) {
        const vx = (playerWorldX - lastPlayerX) / dt;
        const vz = (playerWorldZ - lastPlayerZ) / dt;
        const sp = Math.hypot(vx, vz);
        if (sp < 250) {
          lookaheadVelX = THREE.MathUtils.lerp(lookaheadVelX, vx, 0.18);
          lookaheadVelZ = THREE.MathUtils.lerp(lookaheadVelZ, vz, 0.18);
        } else {
          // Teleport detected: reset velocity & preload around destination smoothly
          lookaheadVelX = 0;
          lookaheadVelZ = 0;
        }
      }
      lastPlayerX = playerWorldX;
      lastPlayerZ = playerWorldZ;
      hasLastPlayerPos = true;

      const velMag = Math.hypot(lookaheadVelX, lookaheadVelZ);
      const speedKmh = driveMotion ? driveMotion.speedKmh : velMag * 3.6;
      const fwdLen = driveMotion ? Math.hypot(driveMotion.fwdX, driveMotion.fwdZ) : velMag;
      const fwdX =
        driveMotion && fwdLen > 0.01
          ? driveMotion.fwdX / fwdLen
          : velMag > 0.5
          ? lookaheadVelX / velMag
          : 0;
      const fwdZ =
        driveMotion && fwdLen > 0.01
          ? driveMotion.fwdZ / fwdLen
          : velMag > 0.5
          ? lookaheadVelZ / velMag
          : -1;
      const isFastCruise = speedKmh >= 65;

      const { cx, cz } = worldToChunkCoords(playerWorldX, playerWorldZ);
      currentPlayerChunkKey = `${cx},${cz}`;
      const lookaheadDistSec = 1.6;
      const aheadX = playerWorldX + Math.max(-320, Math.min(320, lookaheadVelX * lookaheadDistSec));
      const aheadZ = playerWorldZ + Math.max(-320, Math.min(320, lookaheadVelZ * lookaheadDistSec));
      const aheadChunk = worldToChunkCoords(aheadX, aheadZ);

      const dirDotChunk = (ncx: number, ncz: number): number => {
        const dx = ncx - cx;
        const dz = ncz - cz;
        const len = Math.hypot(dx, dz);
        if (len < 0.01) return 1;
        return (dx / len) * fwdX + (dz / len) * fwdZ;
      };

      streamerFrame += 1;
      if (cx !== lastCenterCx || cz !== lastCenterCz) {
        lastCenterCx = cx;
        lastCenterCz = cz;
        const needed = new Set<string>();
        pendingChunkQueue.length = 0;
        prewarmChunkQueue.length = 0;

        // Build ALL chunks in active radius (no rear-chunk skipping -> full world density kept intact!)
        for (let dx = -activeRadiusChunks; dx <= activeRadiusChunks; dx++) {
          for (let dz = -activeRadiusChunks; dz <= activeRadiusChunks; dz++) {
            const ncx = cx + dx;
            const ncz = cz + dz;
            const key = `${ncx},${ncz}`;
            needed.add(key);
            const cached = chunks.get(key);
            if (cached) {
              // Instant 0ms restore from LRU cache — zero rebuild stutter!
              if (!cached.group.visible) {
                cached.group.visible = true;
                worldInstancePool.setChunkVisible(key, true);
                collidersDirty = true;
              }
              chunkLastUsedFrame.set(key, streamerFrame);
            } else {
              pendingChunkQueue.push({ cx: ncx, cz: ncz, key });
            }
          }
        }
        // Queue outer prefetch ring so RAM caches surrounding districts cleanly ahead of driving
        const prewarmR = activeRadiusChunks + 1;
        for (let dx = -prewarmR; dx <= prewarmR; dx++) {
          for (let dz = -prewarmR; dz <= prewarmR; dz++) {
            if (Math.abs(dx) <= activeRadiusChunks && Math.abs(dz) <= activeRadiusChunks) continue;
            const ncx = cx + dx;
            const ncz = cz + dz;
            const key = `${ncx},${ncz}`;
            if (!chunks.has(key)) {
              prewarmChunkQueue.push({ cx: ncx, cz: ncz, key });
            }
          }
        }

        // Prioritize active & prewarm chunks directly AHEAD of driving heading
        const sortByAhead = (a: { cx: number; cz: number }, b: { cx: number; cz: number }) => {
          if (isFastCruise) {
            const sa = -dirDotChunk(a.cx, a.cz) * 1.4 + Math.hypot(a.cx - cx, a.cz - cz) * 0.6;
            const sb = -dirDotChunk(b.cx, b.cz) * 1.4 + Math.hypot(b.cx - cx, b.cz - cz) * 0.6;
            return sa - sb;
          }
          const da = Math.hypot(a.cx - aheadChunk.cx, a.cz - aheadChunk.cz) + Math.hypot(a.cx - cx, a.cz - cz) * 0.65;
          const db = Math.hypot(b.cx - aheadChunk.cx, b.cz - aheadChunk.cz) + Math.hypot(b.cx - cx, b.cz - cz) * 0.65;
          return da - db;
        };
        pendingChunkQueue.sort(sortByAhead);
        prewarmChunkQueue.sort(sortByAhead);
        // Kick off multi-core Web Worker terrain + foliage candidate precomputation ahead of arrival!
        for (let i = 0; i < Math.min(pendingChunkQueue.length, 6); i++) {
          const item = pendingChunkQueue[i];
          requestTerrainPrefetch(item.cx, item.cz, item.key);
        }
        for (let i = 0; i < Math.min(prewarmChunkQueue.length, 6); i++) {
          const item = prewarmChunkQueue[i];
          requestTerrainPrefetch(item.cx, item.cz, item.key);
        }

        // Hide out-of-range chunks inside LRU cache instead of destroying & rebuilding!
        for (const [key, ch] of chunks.entries()) {
          if (!needed.has(key)) {
            if (ch.group.visible) {
              ch.group.visible = false;
              worldInstancePool.setChunkVisible(key, false);
              collidersDirty = true;
            }
          }
        }
      }

      // Strict 1-chunk/frame streaming once spawn ring is populated eliminates driving stutters!
      const buildBudget = chunks.size < 2 ? 2 : maxChunksBuiltPerFrame;
      let builtThisFrame = 0;
      for (let b = 0; b < buildBudget && pendingChunkQueue.length > 0; b++) {
        const next = pendingChunkQueue.shift()!;
        const existing = chunks.get(next.key);
        if (existing) {
          if (!existing.group.visible) {
            existing.group.visible = true;
            worldInstancePool.setChunkVisible(next.key, true);
            collidersDirty = true;
          }
          chunkLastUsedFrame.set(next.key, streamerFrame);
        } else {
          const built = buildChunk(next.cx, next.cz, next.key, false, true);
          built.group.visible = true;
          chunks.set(next.key, built);
          chunkLastUsedFrame.set(next.key, streamerFrame);
          collidersDirty = true;
          builtThisFrame++;
          framesSinceLastBuild = 0;
        }
      }
      if (builtThisFrame === 0) framesSinceLastBuild++;

      // Smooth LRU eviction: max 1 hidden chunk disposed per frame, NEVER on a frame that built a chunk!
      if (builtThisFrame === 0 && chunks.size > maxCachedChunks) {
        let victimKey: string | null = null;
        let victimUsed = Infinity;
        for (const [key, ch] of chunks.entries()) {
          if (ch.group.visible) continue;
          const used = chunkLastUsedFrame.get(key) ?? 0;
          if (used < victimUsed) {
            victimUsed = used;
            victimKey = key;
          }
        }
        if (victimKey) {
          const vChunk = chunks.get(victimKey);
          if (vChunk) {
            disposeChunk(vChunk);
            chunks.delete(victimKey);
            chunkLastUsedFrame.delete(victimKey);
          }
        }
      }

      // Lazy attach any deferred foliage without stacking on build frames
      if (builtThisFrame === 0) {
        for (const ch of chunks.values()) {
          if (!ch.needsFoliageAttach || !ch.group.visible) continue;
          ch.needsFoliageAttach = false;
          attachRealisticFoliageAndPropsToChunk({
            cx: ch.cx,
            cz: ch.cz,
            x0: ch.cx * CHUNK_SIZE_M,
            z0: ch.cz * CHUNK_SIZE_M,
            group: ch.group,
            colliders: ch.colliders,
            isSoftwareGl,
            disableShadows: disableChunkShadows,
            onAdded: (added) => onChunkBuilt?.(added),
            precomputedCandidates: ch.precomputedFoliage,
            instancePool: worldInstancePool,
            chunkKey: ch.key,
            isChunkVisible: () => Boolean(ch.group.parent && ch.group.visible),
          });
          break;
        }
      }

      // Flush dirty cross-chunk GPU instance pools within frame budget
      worldInstancePool.flushDirty(builtThisFrame > 0 ? 4 : 12);

      // Background idle pre-warming of outer ring (fills RAM cache smoothly without ever stacking heavy frames)
      const elapsedMs = typeof performance !== 'undefined' ? performance.now() - updateT0 : 0;
      if (
        !isBackgroundPaused &&
        builtThisFrame === 0 &&
        worldInstancePool.getDirtyPoolCount() === 0 &&
        framesSinceLastBuild >= 5 &&
        pendingChunkQueue.length === 0 &&
        prewarmChunkQueue.length > 0 &&
        dt < 0.020 &&
        elapsedMs < 3.5
      ) {
        const nextPre = prewarmChunkQueue.shift()!;
        if (!chunks.has(nextPre.key) && chunks.size < maxCachedChunks) {
          const built = buildChunk(nextPre.cx, nextPre.cz, nextPre.key, false, false);
          built.group.visible = false;
          chunks.set(nextPre.key, built);
          chunkLastUsedFrame.set(nextPre.key, streamerFrame);
          framesSinceLastBuild = 0;
        }
      }

      if (collidersDirty) {
        activeColliders = [];
        for (const ch of chunks.values()) {
          if (!ch.group.visible) continue;
          for (const col of ch.colliders) {
            activeColliders.push(col);
          }
        }
        collidersDirty = false;
      }

      for (const ch of chunks.values()) {
        if (!ch.group.visible) continue;
        for (const gate of ch.tollGates) {
          const dist = Math.hypot(playerWorldX - gate.x, playerWorldZ - gate.z);
          const targetOpen = dist < 34 ? 1 : 0;
          gate.openRatio = THREE.MathUtils.damp(gate.openRatio, targetOpen, 7.5, dt);
          const angle = gate.openRatio * 1.42;
          for (const arm of gate.arms) {
            arm.rotation.z = angle;
          }
        }
      }
    },
    getActiveColliders: () => activeColliders,
    getPendingChunkCount: () => pendingChunkQueue.length,
    getCachedChunkCount: () => chunks.size,
    preloadAround: (worldX: number, worldZ: number) => {
      const target = worldToChunkCoords(worldX, worldZ);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const ncx = target.cx + dx;
          const ncz = target.cz + dz;
          const key = `${ncx},${ncz}`;
          const existing = chunks.get(key);
          if (existing) {
            existing.group.visible = true;
            worldInstancePool.setChunkVisible(key, true);
            chunkLastUsedFrame.set(key, streamerFrame);
            collidersDirty = true;
          } else {
            const built = buildChunk(ncx, ncz, key, false, true);
            built.group.visible = true;
            chunks.set(key, built);
            chunkLastUsedFrame.set(key, streamerFrame);
            collidersDirty = true;
          }
        }
      }
      worldInstancePool.flushDirty();
      if (collidersDirty) {
        activeColliders = [];
        for (const ch of chunks.values()) {
          if (!ch.group.visible) continue;
          for (const col of ch.colliders) activeColliders.push(col);
        }
        collidersDirty = false;
      }
    },
    getBtsStatus: () => btsLiveSim.getSnapshot(),
    boardBts: (playerX: number, playerZ: number) => {
      if (Math.abs(playerX - BTS_SKYTRAIN_CORRIDOR.x) > 18) return false;
      if (Math.abs(playerZ - btsLiveSim.z) > 28) return false;
      return btsLiveSim.boardPlayer();
    },
    exitBts: () => {
      const st = btsLiveSim.exitPlayer();
      if (!st) return null;
      return { x: BTS_SKYTRAIN_CORRIDOR.x - 5.2, z: st.z, stationNameTh: st.nameTh };
    },
    setBackgroundPaused: (paused: boolean) => {
      isBackgroundPaused = paused;
      if (!paused) ensureWorkers();
    },
    pauseWorkers,
    syncCameraFrustum: (camera: THREE.Camera) => {
      camera.updateMatrixWorld();
      frustumProjMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      cameraFrustum.setFromProjectionMatrix(frustumProjMat);
      for (const ch of chunks.values()) {
        if (!ch.group.visible) continue;
        chunkSphere.center.set(
          ch.cx * CHUNK_SIZE_M + CHUNK_SIZE_M * 0.5 - originX,
          35,
          ch.cz * CHUNK_SIZE_M + CHUNK_SIZE_M * 0.5 - originZ
        );
        chunkSphere.radius = CHUNK_FRUSTUM_RADIUS;
        const inFrustum =
          ch.key === currentPlayerChunkKey || cameraFrustum.intersectsSphere(chunkSphere);
        worldInstancePool.setChunkFrustumVisible(ch.key, inFrustum);
      }
      if (worldInstancePool.getDirtyPoolCount() > 0) {
        worldInstancePool.flushDirty();
      }
    },
    getPoolStats: () => {
      const stats = worldInstancePool.getStats();
      return {
        poolCount: stats.poolCount,
        activeInstances: stats.activeInstances,
        dirtyPools: worldInstancePool.getDirtyPoolCount(),
      };
    },
    dispose: () => {
      isDisposed = true;
      pauseWorkers();
      precomputedTerrain.clear();
      terrainRequested.clear();
      for (const ch of chunks.values()) disposeChunk(ch);
      chunks.clear();
      worldInstancePool.dispose();
      pooledCanopyMat.dispose();
      parentGroup.remove(worldRoot);
      parentGroup.remove(oceanMesh);
      oceanGeo.dispose();
      btsOwnedGeos.forEach((g) => g.dispose());
      btsOwnedMats.forEach((m) => m.dispose());
      sharedTrunkGeo.dispose();
      sharedCanopyMergedGeo.dispose();
      sharedPalmTrunkGeo.dispose();
      sharedPalmCrownShaftGeo.dispose();
      sharedPalmCoconutGeo.dispose();
      sharedPalmCrownGeo.dispose();
      sharedPalmCoconutsMergedGeo.dispose();
      sharedPalmFrondsMergedGeo.dispose();
      sharedLampStructureGeo.dispose();
      sharedBulbGeo.dispose();
      sharedPierGeo.dispose();
      sharedCapGeo.dispose();
      sharedSignalPoleGeo.dispose();
      sharedSignalBoxGeo.dispose();
      sharedLensGeo.dispose();
      sharedRoadBollardGeo.dispose();
      sharedRoadBinGeo.dispose();
    },
  };
}
