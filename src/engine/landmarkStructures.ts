import * as THREE from 'three';
import { assetLibrary, ModelKey, normalizeGltfRoot } from './assetLibrary';
import { harmonizeStylizedObject } from './stylizedMaterialPass';
import type { CityBoxCollider } from './cityCollisions';
import type { SharedWorldMaterials } from './gtaAtmosphere';
import {
  MegaLandmarkDef,
  HomeNeighborhoodPlot,
  canPlaceBuildingFootprint,
  getBaseTerrainHeight,
  queryMegaRoadField,
} from './megaWorldCore';

export interface LandmarkBuildContext {
  group: THREE.Group;
  x0: number;
  z0: number;
  mats: SharedWorldMaterials;
  isSoftwareGl: boolean;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  colliders: CityBoxCollider[];
}

function addBox(
  parent: THREE.Object3D,
  ctx: LandmarkBuildContext,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  px: number,
  py: number,
  pz: number,
  castShadow = true
) {
  const m = new THREE.Mesh(ctx.trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
  m.position.set(px, py, pz);
  m.castShadow = castShadow && !ctx.isSoftwareGl;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addCyl(
  parent: THREE.Object3D,
  ctx: LandmarkBuildContext,
  rt: number,
  rb: number,
  h: number,
  segs: number,
  mat: THREE.Material,
  px: number,
  py: number,
  pz: number,
  rx = 0,
  ry = 0,
  rz = 0
) {
  const m = new THREE.Mesh(ctx.trackGeo(new THREE.CylinderGeometry(rt, rb, h, segs)), mat);
  m.position.set(px, py, pz);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  m.castShadow = !ctx.isSoftwareGl;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

interface NearestRoadHit {
  dx: number;
  dz: number;
  dist: number;
}

/** Probe actual road network along 4 cardinal directions to locate the closest paved asphalt edge. */
function findNearestRoadInfo(wx: number, wz: number, maxDist = 56): NearestRoadHit | null {
  const dirs: ReadonlyArray<[number, number]> = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ];
  let best: NearestRoadHit | null = null;
  for (let d = 4; d <= maxDist; d += 3) {
    for (const [dx, dz] of dirs) {
      const rq = queryMegaRoadField(wx + dx * d, wz + dz * d, 0);
      if (rq.onRoad) {
        if (!best || d < best.dist) {
          best = { dx, dz, dist: d };
        }
      }
    }
    if (best) return best;
  }
  return best;
}

function findSafeOffset(
  wx: number,
  wz: number,
  halfW: number,
  halfD: number,
  preferred: Array<[number, number]>,
  preferRoadside = false
): [number, number] {
  if (preferRoadside) {
    let bestOffset: [number, number] | null = null;
    let bestRoadDist = Infinity;
    for (const [ox, oz] of preferred) {
      if (!canPlaceBuildingFootprint(wx + ox, wz + oz, halfW, halfD, 1.5)) continue;
      const road = findNearestRoadInfo(wx + ox, wz + oz, 56);
      const dist = road ? road.dist : 999;
      if (dist < bestRoadDist) {
        bestRoadDist = dist;
        bestOffset = [ox, oz];
      }
    }
    if (bestOffset) return bestOffset;
  }
  for (const [ox, oz] of preferred) {
    if (canPlaceBuildingFootprint(wx + ox, wz + oz, halfW, halfD, 2.5)) {
      return [ox, oz];
    }
  }
  return preferred[0];
}

/** Add an axis-aligned world-space collider from a local center/half-size rotated around root.rotation.y. */
function pushRotatedCollider(
  ctx: LandmarkBuildContext,
  bWorldX: number,
  bWorldZ: number,
  rotY: number,
  localCX: number,
  localCZ: number,
  halfW: number,
  halfD: number
) {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  const worldCX = bWorldX + localCX * c + localCZ * s;
  const worldCZ = bWorldZ - localCX * s + localCZ * c;
  const wHalfX = Math.abs(c) * halfW + Math.abs(s) * halfD;
  const wHalfZ = Math.abs(s) * halfW + Math.abs(c) * halfD;
  ctx.colliders.push({
    minX: worldCX - wHalfX,
    maxX: worldCX + wHalfX,
    minZ: worldCZ - wHalfZ,
    maxZ: worldCZ + wHalfZ,
  });
}

const pooledAccentMats = new Map<string, THREE.MeshStandardMaterial>();
const pooledApronMats = new Map<string, THREE.Material>();
let sharedDrivewayStripeMat: THREE.MeshStandardMaterial | null = null;

function getPooledAccentMat(hex: string): THREE.MeshStandardMaterial {
  const existing = pooledAccentMats.get(hex);
  if (existing) return existing;
  const accentColor = new THREE.Color(hex);
  const mat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 1.25,
    roughness: 0.25,
  });
  pooledAccentMats.set(hex, mat);
  return mat;
}

function getPooledApronMat(src: THREE.Material): THREE.Material {
  const existing = pooledApronMats.get(src.uuid);
  if (existing) return existing;
  const cloned = src.clone();
  if ('polygonOffset' in cloned) {
    cloned.polygonOffset = true;
    cloned.polygonOffsetFactor = -2;
  }
  pooledApronMats.set(src.uuid, cloned);
  return cloned;
}

function getSharedDrivewayStripeMat(): THREE.MeshStandardMaterial {
  if (!sharedDrivewayStripeMat) {
    sharedDrivewayStripeMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
  }
  return sharedDrivewayStripeMat;
}

function addRoadConnectorApron(
  root: THREE.Group,
  ctx: LandmarkBuildContext,
  apronWidth: number,
  localFrontZ: number,
  roadDist: number,
  mat: THREE.Material
) {
  const apronEndZ = Math.max(localFrontZ + 4, roadDist + 0.6);
  const apronLen = apronEndZ - localFrontZ;
  const apronMat = getPooledApronMat(mat);
  addBox(root, ctx, apronWidth, 0.05, apronLen, apronMat, 0, 0.025, localFrontZ + apronLen * 0.5, false);
  // Crisp painted driveway entry edge lines guiding cars straight from the road into bays/canopy
  const stripeMat = getSharedDrivewayStripeMat();
  const edgeX = apronWidth * 0.5 - 0.35;
  addBox(root, ctx, 0.16, 0.02, Math.max(2, apronLen - 1.2), stripeMat, -edgeX, 0.06, localFrontZ + apronLen * 0.5, false);
  addBox(root, ctx, 0.16, 0.02, Math.max(2, apronLen - 1.2), stripeMat, edgeX, 0.06, localFrontZ + apronLen * 0.5, false);
}

/**
 * Asynchronously replaces procedural placeholder boxes inside a landmark root with
 * its sculpted Blender 4.0 Semi-Stylized Hero GLB (keeping flush aprons/roads visible!).
 */
function attachLandmarkGlb(
  root: THREE.Group,
  ctx: LandmarkBuildContext,
  modelKey: ModelKey,
  targetSize: number,
  axis: 'length' | 'height' | 'max',
  offset: { x?: number; y?: number; z?: number; rotY?: number } = {},
  hideTargets?: THREE.Object3D[]
): void {
  const targets = hideTargets ? [...hideTargets] : root.children.slice();
  for (const t of targets) {
    t.traverse((ch) => {
      if ((ch as THREE.Mesh).isMesh) {
        ch.userData.skipBatch = true;
      }
    });
  }
  void assetLibrary.cloneModel(modelKey, false).then((loaded) => {
    if (!loaded || ctx.group.userData.__chunkDisposed || !root.parent) return;
    const glb = normalizeGltfRoot(loaded.root, targetSize, axis);
    glb.position.set(offset.x ?? 0, offset.y ?? 0, offset.z ?? 0);
    if (offset.rotY) glb.rotation.y = offset.rotY;
    harmonizeStylizedObject(glb, { role: 'landmark', heightSpanM: 6.0, castShadow: !ctx.isSoftwareGl });
    glb.updateMatrix();
    glb.traverse((c) => {
      c.updateMatrix();
      c.matrixAutoUpdate = false;
    });
    for (const t of targets) {
      if (t !== root) t.visible = false;
    }
    root.add(glb);
  });
}

export function buildMegaLandmarkStructure(
  lm: MegaLandmarkDef,
  ctx: LandmarkBuildContext
): void {
  const by = getBaseTerrainHeight(lm.x, lm.z);
  const lx = lm.x - ctx.x0;
  const lz = lm.z - ctx.z0;

  // Always draw clean drive-up illuminated portal ring + corner bollards at (lm.x, lm.z)
  const accentEmissiveMat = getPooledAccentMat(lm.accentHex);
  const ringGeo = ctx.trackGeo(new THREE.RingGeometry(4.1, 5.0, 28));
  ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringGeo, accentEmissiveMat);
  ring.position.set(lx, by + 0.14, lz);
  ctx.group.add(ring);

  // Build signature resort architecture for signature coastal/highland destination landmarks
  if (lm.action === 'home_plot') {
    if (lm.id === 'suburb_east_villa') {
      // Bangsaen–Pattaya Beachfront Pool Villa Resort overlooking the Turquoise Cove!
      const resort = new THREE.Group();
      const vx = lm.x + 28;
      const vz = lm.z;
      const vBy = Math.max(0.05, getBaseTerrainHeight(vx, vz));
      resort.position.set(vx - ctx.x0, vBy, vz - ctx.z0);
      // 2-story white & teak resort villa facing East (+X) toward Bangsaen Cove
      addBox(resort, ctx, 20, 0.45, 26, ctx.mats.marbleCivic, 0, 0.22, 0);
      addBox(resort, ctx, 14, 4.4, 20, ctx.mats.suburbWalls[0], -2.5, 2.4, 0);
      addBox(resort, ctx, 11, 3.8, 16, ctx.mats.marbleCivic, -3.5, 6.5, 0);
      addBox(resort, ctx, 0.28, 3.4, 15.6, ctx.mats.architecturalGlass, 4.55, 2.3, 0, false);
      addBox(resort, ctx, 0.28, 2.8, 12.6, ctx.mats.architecturalGlass, 2.05, 6.4, 0, false);
      addBox(resort, ctx, 15.6, 0.36, 21.8, ctx.mats.timberEaves, -2.2, 4.7, 0);
      addBox(resort, ctx, 13.0, 0.38, 18.2, ctx.mats.timberEaves, -3.2, 8.6, 0);
      // Beachfront Infinity Pool facing the sea
      addBox(resort, ctx, 8.2, 0.42, 14.5, ctx.mats.marbleCivic, 11.2, 0.21, 0);
      addBox(resort, ctx, 6.8, 0.24, 12.8, ctx.mats.fountainWater, 11.2, 0.36, 0, false);
      // Wooden boardwalk leading out onto the golden sandy beach
      addBox(resort, ctx, 24, 0.22, 4.2, ctx.mats.timberEaves, 27, 0.14, 0);
      // 4 Tropical Beach Umbrellas & Sun Loungers along the Bangsaen sand
      for (const [ux, uz, cIdx] of [
        [44, -14, 0],
        [48, -5, 1],
        [48, 6, 2],
        [44, 15, 3],
      ] as const) {
        addCyl(resort, ctx, 0.06, 0.07, 2.7, 6, ctx.mats.timberEaves, ux, 1.35, uz);
        const cone = new THREE.Mesh(
          ctx.trackGeo(new THREE.ConeGeometry(2.1, 0.72, 8)),
          ctx.mats.awningMats[cIdx % ctx.mats.awningMats.length]
        );
        cone.position.set(ux, 2.85, uz);
        cone.castShadow = !ctx.isSoftwareGl;
        resort.add(cone);
        addBox(resort, ctx, 2.1, 0.28, 0.85, ctx.mats.marbleCivic, ux - 0.8, 0.25, uz + 1.1);
      }
      ctx.group.add(resort);
      ctx.colliders.push({
        minX: vx - 9.8,
        maxX: vx + 4.8,
        minZ: vz - 10.5,
        maxZ: vz + 10.5,
      });
    } else if (lm.id === 'west_highland_mansion') {
      // Doi Suthep Mountain Viewpoint Pavilion & Highland Estate
      const manor = new THREE.Group();
      const mx = lm.x;
      const mz = lm.z - 22;
      const mBy = Math.max(0.05, getBaseTerrainHeight(mx, mz));
      manor.position.set(mx - ctx.x0, mBy, mz - ctx.z0);
      addBox(manor, ctx, 24, 0.55, 18, ctx.mats.marbleCivic, 0, 0.27, 0);
      addBox(manor, ctx, 18, 4.6, 12, ctx.mats.artDecoLimestone, 0, 2.6, -1.5);
      addBox(manor, ctx, 14, 3.8, 10, ctx.mats.suburbWalls[0], 0, 6.8, -1.5);
      addBox(manor, ctx, 12, 2.8, 0.26, ctx.mats.architecturalGlass, 0, 2.5, 4.6, false);
      const roofGeo = ctx.trackGeo(new THREE.ConeGeometry(12.2, 3.6, 4));
      roofGeo.rotateY(Math.PI / 4);
      const roof = new THREE.Mesh(roofGeo, ctx.mats.roofTiles[0]);
      roof.position.set(0, 10.5, -1.5);
      roof.castShadow = !ctx.isSoftwareGl;
      manor.add(roof);
      addBox(manor, ctx, 11, 0.26, 4.5, ctx.mats.fountainWater, 0, 0.42, 6.2, false);
      ctx.group.add(manor);
      ctx.colliders.push({
        minX: mx - 9.5,
        maxX: mx + 9.5,
        minZ: mz - 8.0,
        maxZ: mz + 5.0,
      });
    }
    return;
  }

  const isAutoRoadside =
    lm.action === 'car_dealership' || lm.action === 'garage' || lm.action === 'gas_station';

  const root = new THREE.Group();
  const [ox, oz] = findSafeOffset(
    lm.x,
    lm.z,
    13,
    10,
    isAutoRoadside
      ? [
          [0, -14],
          [0, 14],
          [-14, 0],
          [14, 0],
          [0, -20],
          [0, 20],
          [-20, 0],
          [20, 0],
        ]
      : [
          [0, -18],
          [0, 18],
          [-18, 0],
          [18, 0],
        ],
    isAutoRoadside
  );
  const bWorldX = lm.x + ox;
  const bWorldZ = lm.z + oz;
  const bGroundY = getBaseTerrainHeight(bWorldX, bWorldZ);
  root.position.set(bWorldX - ctx.x0, bGroundY, bWorldZ - ctx.z0);

  // Orient automotive landmarks directly facing the closest real asphalt road centerline!
  const nearestRoad = isAutoRoadside ? findNearestRoadInfo(bWorldX, bWorldZ, 56) : null;
  const rotY = nearestRoad
    ? Math.atan2(nearestRoad.dx, nearestRoad.dz)
    : Math.atan2(-ox, -oz);
  root.rotation.y = rotY;
  const roadEdgeDist = nearestRoad ? nearestRoad.dist : Math.hypot(ox, oz);

  let colHalfW = 11.5;
  let colHalfD = 8.5;

  const flushPadMat = ctx.trackMat(ctx.mats.sidewalkConcrete.clone());
  flushPadMat.polygonOffset = true;
  flushPadMat.polygonOffsetFactor = -1;

  switch (lm.action) {
    case 'car_dealership': {
      // Luxury Glass Supercar Showroom Pavilion + Flush Forecourt + Wide Paved Road Apron
      const apronKeepStart = root.children.length;
      addBox(root, ctx, 24, 0.06, 16, flushPadMat, 0, 0.03, 0, false);
      addRoadConnectorApron(root, ctx, 22, 7.6, roadEdgeDist, ctx.mats.asphaltHighway);
      const bldStartIdx = root.children.length;
      addBox(root, ctx, 21.5, 7.2, 13, ctx.mats.glassTowers[1], 0, 3.63, -0.5);
      addBox(root, ctx, 23.2, 0.75, 15.2, ctx.mats.darkSteel, 0, 7.55, -0.5);
      addBox(root, ctx, 18.0, 0.45, 0.6, accentEmissiveMat, 0, 7.85, 7.0);
      for (const px of [-10.6, -3.6, 3.6, 10.6]) {
        addBox(root, ctx, 0.55, 7.5, 0.55, ctx.mats.steelPole, px, 3.75, 6.3);
      }
      addCyl(root, ctx, 3.2, 3.5, 0.24, 20, ctx.mats.marbleCivic, -6.5, 0.16, 8.6);
      addBox(root, ctx, 4.1, 0.78, 1.9, ctx.mats.goldAccent, -6.5, 0.68, 8.6);
      addBox(root, ctx, 2.0, 0.52, 1.6, ctx.mats.architecturalGlass, -6.6, 1.22, 8.6);
      void apronKeepStart;
      attachLandmarkGlb(root, ctx, 'lm_supercar_showroom', 24.4, 'length', { z: 0.4 }, root.children.slice(bldStartIdx));
      pushRotatedCollider(ctx, bWorldX, bWorldZ, rotY, 0, -0.5, 11.2, 6.6);
      ctx.group.add(root);
      return;
    }

    case 'garage': {
      // Twin-Bay Dyno Pro Auto Shop + Flush Concrete Apron Direct to Road Asphalt + Drivable Open Bays!
      addBox(root, ctx, 23, 0.06, 15, flushPadMat, 0, 0.03, 0, false);
      addRoadConnectorApron(root, ctx, 21, 7.1, roadEdgeDist, ctx.mats.asphaltHighway);
      const bldStartIdx = root.children.length;
      addBox(root, ctx, 21, 6.4, 9.2, ctx.mats.concreteWalls[1], 0, 3.23, -2.8);
      addBox(root, ctx, 22.6, 0.9, 13.8, ctx.mats.darkSteel, 0, 6.85, -0.4);
      addBox(root, ctx, 19.5, 0.38, 0.45, accentEmissiveMat, 0, 6.72, 6.45);
      addBox(root, ctx, 11.2, 0.65, 0.28, accentEmissiveMat, 0, 5.45, 2.05);
      for (const bx of [-5.4, 5.4]) {
        addBox(root, ctx, 6.4, 4.4, 0.16, ctx.mats.darkSteel, bx, 2.25, 1.88);
        addBox(root, ctx, 0.32, 3.4, 0.32, accentEmissiveMat, bx - 2.65, 1.75, 5.6);
        addBox(root, ctx, 0.32, 3.4, 0.32, accentEmissiveMat, bx + 2.65, 1.75, 5.6);
      }
      const hideGarage = root.children.slice(bldStartIdx);
      const bayLineMat = ctx.trackMat(
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -3 })
      );
      for (const bx of [-5.4, 5.4]) {
        addBox(root, ctx, 4.8, 0.02, 5.2, bayLineMat, bx, 0.055, 4.6, false);
      }
      attachLandmarkGlb(root, ctx, 'lm_dyno_garage', 22.8, 'length', { z: -0.4 }, hideGarage);
      pushRotatedCollider(ctx, bWorldX, bWorldZ, rotY, 0, -2.8, 10.6, 4.8);
      ctx.group.add(root);
      return;
    }

    case 'gas_station': {
      // Full Fuel Canopy + 4 Illuminated Pumps + Flush Forecourt + Direct Road Connector Apron!
      addBox(root, ctx, 24, 0.06, 18, flushPadMat, 0, 0.03, 0, false);
      addRoadConnectorApron(root, ctx, 22, 8.6, roadEdgeDist, ctx.mats.asphaltHighway);
      const bldStartIdx = root.children.length;
      addBox(root, ctx, 18, 0.78, 8.5, ctx.mats.marbleCivic, 0, 5.6, 3.8);
      addBox(root, ctx, 18.2, 0.36, 8.7, accentEmissiveMat, 0, 5.35, 3.8);
      for (const [cx, cz] of [[-7.2, 2.0], [7.2, 2.0], [-7.2, 5.6], [7.2, 5.6]]) {
        addCyl(root, ctx, 0.28, 0.32, 5.4, 10, ctx.mats.steelPole, cx, 2.7, cz);
      }
      for (const px of [-3.6, 0, 3.6]) {
        addBox(root, ctx, 0.9, 1.75, 0.6, ctx.mats.suburbWalls[0], px, 0.92, 3.8);
        addBox(root, ctx, 0.65, 0.55, 0.64, accentEmissiveMat, px, 1.3, 3.8);
      }
      addBox(root, ctx, 16, 4.4, 6.2, ctx.mats.glassTowers[2], 0, 2.23, -5.2);
      addBox(root, ctx, 16.4, 0.5, 6.5, accentEmissiveMat, 0, 4.65, -5.2);
      attachLandmarkGlb(root, ctx, 'lm_gas_station', 18.8, 'length', { z: 0 }, root.children.slice(bldStartIdx));
      pushRotatedCollider(ctx, bWorldX, bWorldZ, rotY, 0, -5.2, 8.2, 3.25);
      ctx.group.add(root);
      return;
    }

    case 'bank':
    case 'stock_exchange': {
      addBox(root, ctx, 24, 0.65, 20, ctx.mats.marbleCivic, 0, 0.32, 0);
      addBox(root, ctx, 20, 9.5, 16, ctx.mats.marbleCivic, 0, 5.1, 0);
      for (let cx = -7.5; cx <= 7.5; cx += 3.0) {
        addCyl(root, ctx, 0.45, 0.52, 8.6, 12, ctx.mats.artDecoLimestone, cx, 4.9, 8.3);
      }
      addBox(root, ctx, 15.5, 22, 12.5, ctx.mats.glassTowers[lm.action === 'bank' ? 2 : 0], 0, 20.5, 0);
      addBox(root, ctx, 16.2, 0.7, 13.2, accentEmissiveMat, 0, 31.8, 0);
      addCyl(root, ctx, 0.2, 2.2, 9.5, 8, ctx.mats.goldAccent, 0, 36.5, 0);
      attachLandmarkGlb(root, ctx, 'lm_bank_hq', 47.0, 'height');
      colHalfW = 11.5;
      colHalfD = 9.5;
      break;
    }

    case 'hospital': {
      const crossMat = ctx.trackMat(
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.9, roughness: 0.3 })
      );
      addBox(root, ctx, 24, 0.4, 18, ctx.mats.marbleCivic, 0, 0.2, 0);
      addBox(root, ctx, 22, 14, 14, ctx.mats.marbleCivic, 0, 7.2, -1);
      addBox(root, ctx, 20.5, 1.8, 14.3, ctx.mats.glassTowers[0], 0, 5.5, -1);
      addBox(root, ctx, 20.5, 1.8, 14.3, ctx.mats.glassTowers[0], 0, 9.5, -1);
      addBox(root, ctx, 1.2, 4.2, 0.35, crossMat, 0, 10.6, 6.2);
      addBox(root, ctx, 4.2, 1.2, 0.35, crossMat, 0, 10.6, 6.22);
      addCyl(root, ctx, 4.6, 4.6, 0.3, 20, ctx.mats.darkSteel, 0, 14.35, -1);
      addBox(root, ctx, 10, 0.45, 5.5, ctx.mats.marbleCivic, 0, 4.1, 7.4);
      addCyl(root, ctx, 0.28, 0.32, 3.9, 10, ctx.mats.marbleCivic, -4.4, 2.05, 9.6);
      addCyl(root, ctx, 0.28, 0.32, 3.9, 10, ctx.mats.marbleCivic, 4.4, 2.05, 9.6);
      attachLandmarkGlb(root, ctx, 'lm_hospital', 24.0, 'length');
      colHalfW = 11.5;
      colHalfD = 8.5;
      break;
    }

    case 'job_center':
    case 'real_estate': {
      addBox(root, ctx, 22, 0.4, 18, ctx.mats.marbleCivic, 0, 0.2, 0);
      addBox(root, ctx, 18, 22, 14, ctx.mats.glassTowers[lm.action === 'job_center' ? 1 : 3], 0, 11.2, 0);
      addBox(root, ctx, 20.5, 1.1, 15.8, ctx.mats.darkSteel, 0, 4.8, 0);
      addBox(root, ctx, 19.0, 0.5, 14.6, accentEmissiveMat, 0, 22.4, 0);
      attachLandmarkGlb(root, ctx, lm.action === 'job_center' ? 'bld_office_glass' : 'bld_office_deco', 34.0, 'height');
      colHalfW = 10.5;
      colHalfD = 8.5;
      break;
    }

    case 'casino': {
      addBox(root, ctx, 30, 0.5, 24, ctx.mats.marbleCivic, 0, 0.25, 0);
      addBox(root, ctx, 26, 9.5, 18, ctx.mats.artDecoLimestone, 0, 5.0, -1);
      addBox(root, ctx, 18, 22, 13, ctx.mats.glassTowers[2], 0, 20.5, -1);
      addBox(root, ctx, 19.2, 1.1, 14.2, ctx.mats.goldAccent, 0, 31.8, -1);
      addCyl(root, ctx, 0.3, 4.5, 8.0, 12, ctx.mats.goldAccent, 0, 36.2, -1);
      addBox(root, ctx, 16, 0.9, 6.2, ctx.mats.goldAccent, 0, 6.8, 9.8);
      addBox(root, ctx, 14.5, 0.45, 0.5, accentEmissiveMat, 0, 7.1, 12.95);
      for (const cx of [-6.4, -3.8, -1.2, 1.2, 3.8, 6.4]) {
        addCyl(root, ctx, 0.38, 0.44, 6.4, 12, ctx.mats.goldAccent, cx, 3.4, 11.4);
      }
      attachLandmarkGlb(root, ctx, 'lm_grand_casino', 42.0, 'height');
      colHalfW = 14.5;
      colHalfD = 11.0;
      break;
    }

    case 'airport': {
      // North International Airport: 220m Paved Runway + Piano Keys + Modern Glass Terminal + ATC Tower + Metallic Widebody Jetliner
      const whitePaintMat = ctx.mats.aircraftWhite;
      addBox(root, ctx, 118, 0.26, 72, ctx.mats.sidewalkConcrete, 0, 0.13, -18, false);
      addBox(root, ctx, 220, 0.28, 28, ctx.mats.asphaltHighway, 0, 0.16, -64, false);
      for (const endX of [-102, 102] as const) {
        for (let k = -3; k <= 3; k++) {
          if (k === 0) continue;
          addBox(root, ctx, 6.2, 0.04, 1.45, whitePaintMat, endX, 0.32, -64 + k * 3.1, false);
        }
      }
      for (let dx = -84; dx <= 84; dx += 18) {
        addBox(root, ctx, 8.5, 0.04, 0.65, whitePaintMat, dx, 0.32, -64, false);
      }
      for (let lx = -104; lx <= 104; lx += 26) {
        for (const lz of [-78.8, -49.2] as const) {
          addCyl(root, ctx, 0.24, 0.28, 0.45, 6, accentEmissiveMat, lx, 0.38, lz);
        }
      }
      const termStartIdx = root.children.length;
      addBox(root, ctx, 58, 9.2, 18, ctx.mats.architecturalGlass, -6, 4.7, -22);
      addBox(root, ctx, 62, 0.9, 22, ctx.mats.marbleCivic, -6, 9.6, -22);
      addBox(root, ctx, 54, 0.48, 0.6, accentEmissiveMat, -6, 9.6, -10.8);
      const termHolders = root.children.slice(termStartIdx);
      attachLandmarkGlb(root, ctx, 'lm_airport_terminal', 60.0, 'length', { x: -6, z: -22 }, termHolders);
      for (const jx of [-22, 10] as const) {
        addBox(root, ctx, 3.0, 2.8, 12, ctx.mats.marbleCivic, jx, 4.2, -36);
        addCyl(root, ctx, 0.28, 0.32, 4.0, 8, ctx.mats.darkSteel, jx, 2.0, -40);
      }
      addBox(root, ctx, 8.2, 3.2, 8.2, ctx.mats.marbleCivic, 34, 1.6, -22);
      addCyl(root, ctx, 2.4, 3.2, 26, 12, ctx.mats.marbleCivic, 34, 15.2, -22);
      addCyl(root, ctx, 5.6, 3.4, 4.4, 12, ctx.mats.architecturalGlass, 34, 29.8, -22);
      addCyl(root, ctx, 6.0, 5.8, 0.7, 12, ctx.mats.darkSteel, 34, 32.3, -22);
      addBox(root, ctx, 5.6, 0.65, 0.45, accentEmissiveMat, 34, 33.4, -22);

      // Sculpted Widebody Airliner swapped to Blender GLB
      const plane = new THREE.Group();
      plane.position.set(-22, 0.26, -45);
      plane.rotation.y = Math.PI * 0.12;
      addCyl(plane, ctx, 1.75, 1.7, 24, 14, whitePaintMat, 0, 3.3, 0, 0, 0, Math.PI / 2);
      const nose = new THREE.Mesh(ctx.trackGeo(new THREE.ConeGeometry(1.72, 4.8, 14)), whitePaintMat);
      nose.rotation.z = -Math.PI / 2;
      nose.position.set(14.3, 3.25, 0);
      const tailCone = new THREE.Mesh(ctx.trackGeo(new THREE.ConeGeometry(1.7, 4.2, 12)), whitePaintMat);
      tailCone.rotation.z = Math.PI / 2;
      tailCone.position.set(-14.0, 3.45, 0);
      plane.add(nose, tailCone);
      addBox(plane, ctx, 2.1, 0.62, 2.3, ctx.mats.architecturalGlass, 12.2, 3.9, 0);
      addBox(plane, ctx, 20.5, 0.34, 3.56, ctx.mats.architecturalGlass, 0, 3.65, 0);
      addBox(plane, ctx, 22.0, 0.28, 3.58, accentEmissiveMat, -0.5, 3.05, 0);
      for (const side of [-1, 1] as const) {
        const wing = new THREE.Mesh(ctx.trackGeo(new THREE.BoxGeometry(4.2, 0.3, 13.5)), whitePaintMat);
        wing.position.set(0.4, 2.55, side * 8.2);
        wing.rotation.y = side * 0.34;
        wing.rotation.x = -side * 0.04;
        const winglet = new THREE.Mesh(ctx.trackGeo(new THREE.BoxGeometry(1.6, 1.6, 0.22)), accentEmissiveMat);
        winglet.position.set(-2.2, 3.45, side * 14.3);
        const eng = new THREE.Mesh(ctx.trackGeo(new THREE.CylinderGeometry(0.75, 0.65, 3.2, 12)), ctx.mats.darkSteel);
        eng.rotation.z = Math.PI / 2;
        eng.position.set(2.1, 1.78, side * 5.4);
        const hStab = new THREE.Mesh(ctx.trackGeo(new THREE.BoxGeometry(2.3, 0.24, 5.2)), whitePaintMat);
        hStab.position.set(-11.2, 3.7, side * 2.7);
        hStab.rotation.y = side * 0.32;
        plane.add(wing, winglet, eng, hStab);
      }
      const tailFin = new THREE.Mesh(ctx.trackGeo(new THREE.BoxGeometry(4.4, 5.4, 0.4)), accentEmissiveMat);
      tailFin.position.set(-10.8, 5.9, 0);
      tailFin.rotation.z = 0.24;
      plane.add(tailFin);
      addCyl(plane, ctx, 0.12, 0.14, 1.7, 8, ctx.mats.steelPole, 10.6, 1.15, 0);
      addCyl(plane, ctx, 0.4, 0.4, 0.55, 10, ctx.mats.darkSteel, 10.6, 0.4, 0, Math.PI / 2, 0, 0);
      for (const gz of [-3.0, 3.0] as const) {
        addCyl(plane, ctx, 0.16, 0.18, 2.0, 8, ctx.mats.steelPole, 0.4, 1.35, gz);
        addCyl(plane, ctx, 0.52, 0.52, 0.8, 10, ctx.mats.darkSteel, 0.4, 0.52, gz, Math.PI / 2, 0, 0);
      }
      root.add(plane);
      attachLandmarkGlb(plane, ctx, 'lm_airliner', 31.0, 'length', {}, plane.children.slice());

      ctx.colliders.push({
        minX: bWorldX - 36,
        maxX: bWorldX + 39,
        minZ: bWorldZ - 32,
        maxZ: bWorldZ - 12,
      });
      ctx.group.add(root);
      return;
    }

    case 'racetrack': {
      const redCurbMat = ctx.trackMat(new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.48 }));
      const whiteCurbMat = ctx.mats.aircraftWhite;
      const trackCenterZ = -34;
      const straightLen = 104;
      const loopHalfZ = 34;
      const trackW = 16;

      addBox(root, ctx, straightLen + 48, 0.16, loopHalfZ * 2 + 28, ctx.mats.parkGrass, 0, 0.08, trackCenterZ, false);
      addBox(root, ctx, straightLen, 0.22, trackW, ctx.mats.asphaltHighway, 0, 0.14, trackCenterZ + loopHalfZ, false);
      addBox(root, ctx, straightLen, 0.22, trackW, ctx.mats.asphaltHighway, 0, 0.14, trackCenterZ - loopHalfZ, false);
      const curveSteps = 12;
      for (const endSide of [-1, 1] as const) {
        const cx = endSide * (straightLen * 0.5);
        for (let s = 0; s < curveSteps; s++) {
          const a0 = -Math.PI / 2 + (s / curveSteps) * Math.PI;
          const a1 = -Math.PI / 2 + ((s + 1) / curveSteps) * Math.PI;
          const am = (a0 + a1) * 0.5;
          const px = cx + endSide * Math.cos(am) * loopHalfZ;
          const pz = trackCenterZ + Math.sin(am) * loopHalfZ;
          const chord = 2 * loopHalfZ * Math.sin(Math.PI / (2 * curveSteps)) + 1.4;
          const seg = new THREE.Mesh(
            ctx.trackGeo(new THREE.BoxGeometry(trackW, 0.22, chord)),
            ctx.mats.asphaltHighway
          );
          seg.position.set(px, 0.14, pz);
          seg.rotation.y = -endSide * am;
          seg.receiveShadow = true;
          root.add(seg);

          for (const kSide of [-1, 1] as const) {
            const kr = loopHalfZ + kSide * (trackW * 0.5 + 0.85);
            const kx = cx + endSide * Math.cos(am) * kr;
            const kz = trackCenterZ + Math.sin(am) * kr;
            const kerb = new THREE.Mesh(
              ctx.trackGeo(new THREE.BoxGeometry(1.6, 0.26, chord * 0.92)),
              s % 2 === 0 ? redCurbMat : whiteCurbMat
            );
            kerb.position.set(kx, 0.16, kz);
            kerb.rotation.y = -endSide * am;
            root.add(kerb);
          }
        }
      }
      for (let kz = -6.6; kz <= 6.6; kz += 1.65) {
        for (let col = 0; col < 2; col++) {
          addBox(
            root,
            ctx,
            1.4,
            0.04,
            1.6,
            (Math.round(kz / 1.65) + col) % 2 === 0 ? whiteCurbMat : ctx.mats.darkSteel,
            -0.7 + col * 1.4,
            0.27,
            trackCenterZ + loopHalfZ + kz,
            false
          );
        }
      }
      addBox(root, ctx, 1.4, 8.6, 1.4, ctx.mats.darkSteel, 0, 4.3, trackCenterZ + loopHalfZ - 9.2);
      addBox(root, ctx, 1.4, 8.6, 1.4, ctx.mats.darkSteel, 0, 4.3, trackCenterZ + loopHalfZ + 9.2);
      addBox(root, ctx, 1.8, 2.1, 20.2, ctx.mats.darkSteel, 0, 7.8, trackCenterZ + loopHalfZ);
      addBox(root, ctx, 2.0, 0.65, 16.0, accentEmissiveMat, 0, 7.8, trackCenterZ + loopHalfZ);

      addBox(root, ctx, 42, 4.8, 10, ctx.mats.marbleCivic, 0, 2.5, trackCenterZ + 12);
      addBox(root, ctx, 44, 0.65, 11.5, ctx.mats.darkSteel, 0, 5.2, trackCenterZ + 12);
      addBox(root, ctx, 42, 0.45, 0.4, redCurbMat, 0, 4.6, trackCenterZ + 17.2);

      const gsBaseZ = trackCenterZ + loopHalfZ + 14.5;
      const gsStartIdx = root.children.length;
      for (let tier = 0; tier < 4; tier++) {
        addBox(root, ctx, 44, 1.25, 3.0, ctx.mats.concreteWalls[tier % 2], 0, 0.7 + tier * 1.25, gsBaseZ + tier * 2.5);
      }
      addBox(root, ctx, 46, 0.55, 13.0, ctx.mats.awningMats[0], 0, 8.6, gsBaseZ + 3.8);
      for (const px of [-21, -12.6, -4.2, 4.2, 12.6, 21] as const) {
        addCyl(root, ctx, 0.26, 0.3, 8.4, 8, ctx.mats.darkSteel, px, 4.2, gsBaseZ + 8.6);
        addCyl(root, ctx, 0.2, 0.24, 3.4, 8, ctx.mats.steelPole, px, 6.8, gsBaseZ + 0.5);
      }
      attachLandmarkGlb(
        root,
        ctx,
        'lm_racetrack_grandstand',
        44.0,
        'length',
        { z: gsBaseZ + 4.2, rotY: Math.PI },
        root.children.slice(gsStartIdx)
      );
      ctx.colliders.push({
        minX: bWorldX - 23,
        maxX: bWorldX + 23,
        minZ: bWorldZ + gsBaseZ - 2,
        maxZ: bWorldZ + gsBaseZ + 10,
      });
      ctx.group.add(root);
      return;
    }
  }

  ctx.group.add(root);
  ctx.colliders.push({
    minX: bWorldX - colHalfW,
    maxX: bWorldX + colHalfW,
    minZ: bWorldZ - colHalfD,
    maxZ: bWorldZ + colHalfD,
  });
}

export function buildHomePlotExterior(
  hp: HomeNeighborhoodPlot,
  ctx: LandmarkBuildContext
): void {
  const by = getBaseTerrainHeight(hp.x, hp.z);
  const root = new THREE.Group();
  const [ox, oz] = findSafeOffset(hp.x, hp.z, 12, 10, [
    [0, -16],
    [0, 16],
    [-16, 0],
    [16, 0],
  ]);
  const bWorldX = hp.x + ox;
  const bWorldZ = hp.z + oz;
  const bGroundY = getBaseTerrainHeight(bWorldX, bWorldZ);
  root.position.set(bWorldX - ctx.x0, bGroundY, bWorldZ - ctx.z0);
  root.rotation.y = Math.atan2(-ox, -oz);

  const homeBeaconMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 1.1 })
  );
  const ringGeo = ctx.trackGeo(new THREE.RingGeometry(3.4, 4.2, 24));
  ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringGeo, homeBeaconMat);
  ring.position.set(hp.x - ctx.x0, by + 0.14, hp.z - ctx.z0);
  ctx.group.add(ring);

  if (hp.tier === 'condo') {
    addBox(root, ctx, 20, 0.4, 18, ctx.mats.marbleCivic, 0, 0.2, 0);
    addBox(root, ctx, 15, 36, 13, ctx.mats.glassTowers[1], 0, 18, 0);
    addBox(root, ctx, 16.5, 0.7, 14.5, ctx.mats.goldAccent, 0, 36.2, 0);
    addBox(root, ctx, 11, 0.5, 4.8, ctx.mats.marbleCivic, 0, 4.2, 8.2);
    attachLandmarkGlb(root, ctx, 'bld_condo_highrise', 38.0, 'height');
  } else {
    addBox(root, ctx, 24, 0.25, 20, ctx.mats.parkGrass, 0, 0.12, 0);
    addBox(root, ctx, 15, 6.8, 11, ctx.mats.suburbWalls[0], -1, 3.5, 0);
    addBox(root, ctx, 6.5, 3.2, 7.5, ctx.mats.concreteWalls[1], 8.2, 1.7, 1.5);
    const roofGeo = ctx.trackGeo(new THREE.ConeGeometry(11.4, 3.0, 4));
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, ctx.mats.roofTiles[0]);
    roof.position.set(-1, 8.4, 0);
    roof.castShadow = !ctx.isSoftwareGl;
    root.add(roof);
    if (hp.tier === 'pool_villa' || hp.tier === 'hillside_mansion') {
      addBox(root, ctx, 9.0, 0.26, 4.8, ctx.mats.fountainWater, 3.2, 0.25, 7.2);
    }
    attachLandmarkGlb(root, ctx, 'bld_tropical_villa', 20.5, 'length');
  }

  ctx.group.add(root);
  ctx.colliders.push({
    minX: bWorldX - 10.5,
    maxX: bWorldX + 10.5,
    minZ: bWorldZ - 8.5,
    maxZ: bWorldZ + 8.5,
  });
}
