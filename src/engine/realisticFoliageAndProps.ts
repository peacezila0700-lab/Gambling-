import * as THREE from 'three';
import { assetLibrary, ModelKey } from './assetLibrary';
import {
  buildInstancedGlbGroup,
  loadGlbInstancedParts,
  packGlbPartWorldMatrices,
} from './glbInstancer';
import { WorldInstancePool } from './worldInstancePool';
import { harmonizeStylizedObject } from './stylizedMaterialPass';
import {
  getContactShadowTexture,
  getLeafCardTexture,
  getTreeBarkMaps,
} from './worldTextureAtlas';
import { CityBoxCollider } from './cityCollisions';
import {
  CBD_BLOCK_SPACING_M,
  CBD_HALF_EXTENT_M,
  CHUNK_SIZE_M,
  MEGA_HOME_PLOTS,
  MEGA_LANDMARKS,
  SUBURB_BLOCK_SPACING_M,
  canPlaceRoadsideProp,
  getMegaBiomeAt,
  hashChunkSeed,
  queryMegaRoadField,
} from './megaWorldCore';

export interface EzTreeTemplate {
  branchesGeo: THREE.BufferGeometry;
  branchesMat: THREE.Material;
  leavesGeo: THREE.BufferGeometry;
  leavesMat: THREE.Material;
  parts?: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material }>;
}

export interface RealisticTreeTemplates {
  oak: EzTreeTemplate;
  ash: EzTreeTemplate;
}

let cachedTreeTemplates: RealisticTreeTemplates | null = null;
let treeTemplatesPromise: Promise<RealisticTreeTemplates | null> | null = null;
let sharedContactShadowGeo: THREE.PlaneGeometry | null = null;
let sharedContactShadowMat: THREE.MeshBasicMaterial | null = null;

function applyFoliageCardMaterial(
  mat: THREE.MeshStandardMaterial,
  kind: 'rain_tree' | 'bougainvillea' | 'palm',
  hasVertexColor: boolean
): void {
  const leafTex = getLeafCardTexture(kind);
  if (leafTex) {
    mat.map = leafTex;
  }
  mat.color.setHex(0xffffff);
  mat.alphaTest = 0.42;
  mat.transparent = false;
  mat.side = THREE.DoubleSide;
  mat.depthWrite = true;
  mat.roughness = 0.76;
  mat.metalness = 0.0;
  mat.envMapIntensity = 0.48;
  mat.vertexColors = hasVertexColor;
  mat.userData.__hasCustomWorldShader = true;

  // Lightweight warm backlit foliage scatter so sunlight penetrates tropical crowns
  mat.customProgramCacheKey = () => `bkk_leaf_card_sss_v1_${kind}`;
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `// Subtle warm sunlit subsurface scatter through overlapping tropical leaf cards
gl_FragColor.rgb += vec3(0.055, 0.085, 0.025) * max(0.0, diffuseColor.g - 0.12);
#include <dithering_fragment>`
    );
  };
  mat.needsUpdate = true;
}

/**
 * Loads alpha-card Blender 4.0 tree templates (`tree_rain_tree` + `tree_bougainvillea`)
 * with real bark PBR maps and alpha-tested curved leaf cards with spherical bent normals.
 */
function extractMergedTreeTemplate(
  root: THREE.Object3D,
  targetHeightM: number,
  leafKind: 'rain_tree' | 'bougainvillea'
): EzTreeTemplate | null {
  harmonizeStylizedObject(root, { role: 'foliage' });
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const rawHeight = Math.max(0.5, box.max.y - box.min.y);
  const scale = targetHeightM / rawHeight;
  const minY = box.min.y;
  const xform = new THREE.Matrix4().makeTranslation(0, -minY, 0);
  xform.premultiply(new THREE.Matrix4().makeScale(scale, scale, scale));

  const barkMaps = getTreeBarkMaps();
  const parts: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material }> = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!rawMat) return;

    const std = rawMat as THREE.MeshStandardMaterial;
    const mName = (std.name || '').toLowerCase();
    const g = mesh.geometry.clone();
    g.applyMatrix4(mesh.matrixWorld);
    g.applyMatrix4(xform);
    g.computeBoundingSphere();

    if ('isMeshStandardMaterial' in std && std.isMeshStandardMaterial) {
      if (mName.includes('leaves') || mName.includes('leaf') || mName.includes('frond')) {
        applyFoliageCardMaterial(
          std,
          mName.includes('palm') ? 'palm' : leafKind,
          Boolean(g.getAttribute('color'))
        );
      } else if (mName.includes('bark') && barkMaps) {
        std.map = barkMaps.map;
        std.normalMap = barkMaps.normalMap;
        std.normalScale = new THREE.Vector2(0.85, 0.85);
        std.color.setHex(0xd6cfc5);
        std.roughness = 0.94;
        std.envMapIntensity = 0.35;
        std.needsUpdate = true;
      }
    }

    parts.push({ geo: g, mat: rawMat });
  });

  if (parts.length === 0) return null;
  const first = parts[0];
  const last = parts[parts.length - 1];
  return {
    branchesGeo: first.geo,
    branchesMat: first.mat,
    leavesGeo: last.geo,
    leavesMat: last.mat,
    parts,
  };
}

export function loadEzTreeTemplates(): Promise<RealisticTreeTemplates | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  if (cachedTreeTemplates) return Promise.resolve(cachedTreeTemplates);
  if (treeTemplatesPromise) return treeTemplatesPromise;

  treeTemplatesPromise = (async () => {
    try {
      const [rainLoaded, bougLoaded] = await Promise.all([
        assetLibrary.cloneModel('tree_rain_tree', false),
        assetLibrary.cloneModel('tree_bougainvillea', false),
      ]);
      const oak = rainLoaded ? extractMergedTreeTemplate(rainLoaded.root, 9.6, 'rain_tree') : null;
      const ash = bougLoaded ? extractMergedTreeTemplate(bougLoaded.root, 7.8, 'bougainvillea') : null;
      if (!oak && !ash) return null;
      cachedTreeTemplates = {
        oak: oak ?? ash!,
        ash: ash ?? oak!,
      };
      return cachedTreeTemplates;
    } catch (err) {
      console.warn('[RealisticFoliage] Could not load alpha-card tree GLBs:', err);
      return null;
    }
  })();

  return treeTemplatesPromise;
}

export interface StreetPropPlacement {
  modelKey: Extract<
    ModelKey,
    'prop_bench' | 'prop_trash_can' | 'prop_hydrant' | 'prop_barrier' | 'prop_thai_street_stall'
  >;
  lx: number;
  by: number;
  lz: number;
  yaw: number;
  targetDim: number;
  axis: 'length' | 'height';
}

export interface RealisticTreePlacement {
  lx: number;
  by: number;
  lz: number;
  yaw: number;
  scale: number;
  species: 'oak' | 'ash';
}

function hitsAnyCollider(
  wx: number,
  wz: number,
  pad: number,
  colliders: readonly CityBoxCollider[]
): boolean {
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (wx >= c.minX - pad && wx <= c.maxX + pad && wz >= c.minZ - pad && wz <= c.maxZ + pad) {
      return true;
    }
  }
  return false;
}

function isProtectedLandmarkOrHome(wx: number, wz: number, extraPad = 4): boolean {
  for (const hp of MEGA_HOME_PLOTS) {
    const r = Math.max(hp.plotHalfW, hp.plotHalfD) + extraPad + 12;
    if (Math.hypot(wx - hp.x, wz - hp.z) < r) return true;
  }
  for (const lm of MEGA_LANDMARKS) {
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
 * Deterministic placement generator for realistic branching shade trees & Poly Haven urban street props.
 * Strictly validates every coordinate against roads, water, Victory Monument roundabout, and building colliders.
 */
export function planChunkRealisticFoliageAndProps(
  cx: number,
  cz: number,
  x0: number,
  z0: number,
  colliders: readonly CityBoxCollider[],
  isSoftwareGl: boolean,
  precomputedCandidates?: {
    trees: RealisticTreePlacement[];
    props: StreetPropPlacement[];
  }
): {
  trees: RealisticTreePlacement[];
  props: StreetPropPlacement[];
} {
  const trees: RealisticTreePlacement[] = [];
  const props: StreetPropPlacement[] = [];

  const inCoreCity = Math.abs(cx) <= 2 && Math.abs(cz) <= 2;
  const maxTrees = isSoftwareGl ? 10 : inCoreCity ? 14 : 10;
  const maxProps = isSoftwareGl ? 4 : Math.abs(cx) <= 1 && Math.abs(cz) <= 1 ? 12 : 0;

  if (precomputedCandidates) {
    for (let i = 0; i < precomputedCandidates.trees.length && trees.length < maxTrees; i++) {
      const t = precomputedCandidates.trees[i];
      if (!hitsAnyCollider(x0 + t.lx, z0 + t.lz, 2.5, colliders)) {
        trees.push(t);
      }
    }
    if (maxProps > 0) {
      for (let i = 0; i < precomputedCandidates.props.length && props.length < maxProps; i++) {
        const p = precomputedCandidates.props[i];
        if (!hitsAnyCollider(x0 + p.lx, z0 + p.lz, 1.2, colliders)) {
          props.push(p);
        }
      }
    }
    return { trees, props };
  }

  const rand = hashChunkSeed(cx + 31, cz - 19, 77);

  // 0. Curated hero boulevard framing across all 4 chunks meeting at Victory Monument (0, 0)
  // Positioned clear of cbd_showroom (24,96) and cbd_garage (-24,96) exclusion radii!
  if ((cx === 0 || cx === -1) && (cz === 0 || cz === -1)) {
    const heroTrees: Array<{ wx: number; wz: number; species: 'oak' | 'ash'; scale: number }> = [
      // Vibrant pink/coral bougainvillea framing all 4 Victory Monument plaza corners
      { wx: 34, wz: 34, species: 'ash', scale: 1.12 },
      { wx: -34, wz: 34, species: 'ash', scale: 1.08 },
      { wx: 34, wz: -34, species: 'ash', scale: 1.1 },
      { wx: -34, wz: -34, species: 'ash', scale: 1.06 },
      // South approach boulevard (between Victory Monument and showroom/garage, then south of spawn)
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
      if (hitsAnyCollider(ht.wx, ht.wz, 2.2, colliders)) continue;
      if (isProtectedLandmarkOrHome(ht.wx, ht.wz, 2)) continue;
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
      key: StreetPropPlacement['modelKey'];
      wx: number;
      wz: number;
      yaw: number;
      dim: number;
      axis: 'length' | 'height';
    }> = [
      // Thai street-food stalls first so they are never crowded out by the prop cap
      { key: 'prop_thai_street_stall', wx: 16.0, wz: 50, yaw: -Math.PI * 0.5, dim: 2.6, axis: 'length' },
      { key: 'prop_thai_street_stall', wx: -16.0, wz: 50, yaw: Math.PI * 0.5, dim: 2.6, axis: 'length' },
      { key: 'prop_thai_street_stall', wx: 30.0, wz: 38, yaw: -Math.PI * 0.75, dim: 2.6, axis: 'length' },
      { key: 'prop_thai_street_stall', wx: -30.0, wz: 38, yaw: Math.PI * 0.75, dim: 2.6, axis: 'length' },
      { key: 'prop_thai_street_stall', wx: 16.0, wz: 140, yaw: -Math.PI * 0.5, dim: 2.6, axis: 'length' },
      { key: 'prop_thai_street_stall', wx: -16.0, wz: 140, yaw: Math.PI * 0.5, dim: 2.6, axis: 'length' },
      // Supporting urban street props at clear spots
      { key: 'prop_bench', wx: 15.2, wz: 54, yaw: -Math.PI * 0.5, dim: 1.85, axis: 'length' },
      { key: 'prop_trash_can', wx: -15.2, wz: 54, yaw: Math.PI * 0.5, dim: 0.96, axis: 'height' },
      { key: 'prop_bench', wx: 15.2, wz: 144, yaw: -Math.PI * 0.5, dim: 1.85, axis: 'length' },
      { key: 'prop_trash_can', wx: -15.2, wz: 144, yaw: Math.PI * 0.5, dim: 0.96, axis: 'height' },
      { key: 'prop_hydrant', wx: 15.0, wz: 164, yaw: -Math.PI * 0.5, dim: 0.88, axis: 'height' },
      { key: 'prop_hydrant', wx: -15.0, wz: 164, yaw: Math.PI * 0.5, dim: 0.88, axis: 'height' },
    ];
    for (const hp of heroProps) {
      if (hp.wx < x0 || hp.wx >= x0 + CHUNK_SIZE_M || hp.wz < z0 || hp.wz >= z0 + CHUNK_SIZE_M) continue;
      if (hitsAnyCollider(hp.wx, hp.wz, 1.0, colliders)) continue;
      if (isProtectedLandmarkOrHome(hp.wx, hp.wz, 0)) continue;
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

  // 1. Plan branching urban shade trees along boulevard planter edges & park fringes
  // Note: x0, z0 are the chunk MIN corner [x0 .. x0 + CHUNK_SIZE_M]
  const step = 48;
  for (let lx = 18; lx <= CHUNK_SIZE_M - 18 && trees.length < maxTrees; lx += step) {
    for (let lz = 18; lz <= CHUNK_SIZE_M - 18 && trees.length < maxTrees; lz += step) {
      const jitterX = (rand() - 0.5) * 20;
      const jitterZ = (rand() - 0.5) * 20;
      const wx = Math.max(x0 + 8, Math.min(x0 + CHUNK_SIZE_M - 8, x0 + lx + jitterX));
      const wz = Math.max(z0 + 8, Math.min(z0 + CHUNK_SIZE_M - 8, z0 + lz + jitterZ));

      const { biome } = getMegaBiomeAt(wx, wz);
      if (biome === 'ocean' || biome === 'river') continue;
      if (!canPlaceRoadsideProp(wx, wz, 'tree')) continue;
      if (isProtectedLandmarkOrHome(wx, wz, 4)) continue;
      if (hitsAnyCollider(wx, wz, 2.8, colliders)) continue;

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

  // 2. Plan Poly Haven CC0 street props along central Bangkok sidewalks & corners
  if (maxProps > 0) {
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

    for (let rx = firstRoadX; rx <= maxWorldX && props.length < maxProps; rx += spacing) {
      const sideOffset = rx === 0 ? 15.2 : 12.9;
      for (let z = minWorldZ + 22; z <= maxWorldZ - 22 && props.length < maxProps; z += 54) {
        const side = rand() < 0.5 ? 1 : -1;
        const wx = rx + side * sideOffset;
        const wz = z + (rand() - 0.5) * 8;
        if (!canPlaceRoadsideProp(wx, wz, 'lamp')) continue;
        if (isProtectedLandmarkOrHome(wx, wz, 2)) continue;
        if (hitsAnyCollider(wx, wz, 1.4, colliders)) continue;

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
          // Pair a realistic trash can right beside some boulevard benches
          if (props.length < maxProps && rand() < 0.55) {
            const tx = wx;
            const tz = wz + 1.55;
            if (canPlaceRoadsideProp(tx, tz, 'lamp') && !hitsAnyCollider(tx, tz, 0.9, colliders)) {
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

    // Also place a few benches/hydrants along E-W boulevards if budget remains
    for (let rz = firstRoadZ; rz <= maxWorldZ && props.length < maxProps; rz += spacing) {
      const sideOffset = rz === 0 ? 15.2 : 12.9;
      for (let x = minWorldX + 26; x <= maxWorldX - 26 && props.length < maxProps; x += 68) {
        const side = rand() < 0.5 ? 1 : -1;
        const wx = x;
        const wz = rz + side * sideOffset;
        if (!canPlaceRoadsideProp(wx, wz, 'lamp')) continue;
        if (hitsAnyCollider(wx, wz, 1.4, colliders)) continue;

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

/**
 * Asynchronously populates a streamed chunk with instanced `@dgreenheck/ez-tree` shade trees
 * and real photogrammetry Poly Haven CC0 street props without blocking chunk build latency.
 */
export function attachRealisticFoliageAndPropsToChunk(opts: {
  cx: number;
  cz: number;
  x0: number;
  z0: number;
  group: THREE.Group;
  colliders: readonly CityBoxCollider[];
  isSoftwareGl: boolean;
  disableShadows?: boolean;
  onAdded?: (added: THREE.Group) => void;
  precomputedCandidates?: {
    trees: RealisticTreePlacement[];
    props: StreetPropPlacement[];
  };
  instancePool?: WorldInstancePool;
  chunkKey?: string;
  isChunkVisible?: () => boolean;
}): void {
  if (typeof window === 'undefined') return;
  const allowCastShadow = !opts.isSoftwareGl && !opts.disableShadows;

  const plan = planChunkRealisticFoliageAndProps(
    opts.cx,
    opts.cz,
    opts.x0,
    opts.z0,
    opts.colliders,
    opts.isSoftwareGl,
    opts.precomputedCandidates
  );

  const usePool = Boolean(opts.instancePool && opts.chunkKey);

  // 1. Attach instanced branching urban shade trees
  if (plan.trees.length > 0) {
    void loadEzTreeTemplates().then((templates) => {
      if (!templates || opts.group.userData.__chunkDisposed) return;

      const dummy = new THREE.Object3D();

      if (usePool && opts.instancePool && opts.chunkKey) {
        const vis = opts.isChunkVisible ? opts.isChunkVisible() : opts.group.visible;
        for (const species of ['oak', 'ash'] as const) {
          const subset = plan.trees.filter((t) => t.species === species);
          if (subset.length === 0) continue;
          const tpl = templates[species];
          const partList =
            tpl.parts && tpl.parts.length > 0
              ? tpl.parts
              : [
                  { geo: tpl.branchesGeo, mat: tpl.branchesMat },
                  { geo: tpl.leavesGeo, mat: tpl.leavesMat },
                ];
          for (let pi = 0; pi < partList.length; pi++) {
            const part = partList[pi];
            const matsArr = new Float32Array(subset.length * 16);
            for (let i = 0; i < subset.length; i++) {
              const item = subset[i];
              dummy.position.set(opts.x0 + item.lx, item.by, opts.z0 + item.lz);
              dummy.rotation.set(0, item.yaw, 0);
              dummy.scale.setScalar(item.scale);
              dummy.updateMatrix();
              matsArr.set(dummy.matrix.elements, i * 16);
            }
            opts.instancePool.registerChunkBucket(
              opts.chunkKey,
              `eztree_${species}_p${pi}`,
              {
                geometry: part.geo,
                material: part.mat,
                castShadow: allowCastShadow,
                receiveShadow: !opts.isSoftwareGl,
              },
              matsArr,
              subset.length,
              vis
            );
          }
        }
        return;
      }

      const addedGroup = new THREE.Group();
      addedGroup.name = 'realistic_ez_trees';
      addedGroup.userData.__isSideDetail = true;

      for (const species of ['oak', 'ash'] as const) {
        const subset = plan.trees.filter((t) => t.species === species);
        if (subset.length === 0) continue;
        const tpl = templates[species];
        const partList =
          tpl.parts && tpl.parts.length > 0
            ? tpl.parts
            : [
                { geo: tpl.branchesGeo, mat: tpl.branchesMat },
                { geo: tpl.leavesGeo, mat: tpl.leavesMat },
              ];

        for (const part of partList) {
          const inst = new THREE.InstancedMesh(part.geo, part.mat, subset.length);
          for (let i = 0; i < subset.length; i++) {
            const item = subset[i];
            dummy.position.set(item.lx, item.by, item.lz);
            dummy.rotation.set(0, item.yaw, 0);
            dummy.scale.setScalar(item.scale);
            dummy.updateMatrix();
            inst.setMatrixAt(i, dummy.matrix);
          }
          inst.instanceMatrix.needsUpdate = true;
          inst.castShadow = allowCastShadow;
          inst.receiveShadow = !opts.isSoftwareGl;
          inst.matrixAutoUpdate = false;
          inst.updateMatrix();
          inst.computeBoundingSphere();
          addedGroup.add(inst);
        }
      }

      if (addedGroup.children.length > 0) {
        opts.group.add(addedGroup);
        opts.onAdded?.(addedGroup);
      }
    });

    // Ground Contact Shadow Decals — pooled into ONE draw call across the entire world!
    const shadowTex = getContactShadowTexture();
    if (shadowTex) {
      if (!sharedContactShadowGeo) {
        sharedContactShadowGeo = new THREE.PlaneGeometry(7.2, 7.2);
        sharedContactShadowGeo.rotateX(-Math.PI / 2);
      }
      if (!sharedContactShadowMat) {
        sharedContactShadowMat = new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -2,
        });
      }
      const sDummy = new THREE.Object3D();
      if (usePool && opts.instancePool && opts.chunkKey) {
        const matsArr = new Float32Array(plan.trees.length * 16);
        for (let i = 0; i < plan.trees.length; i++) {
          const item = plan.trees[i];
          const radiusScale = item.scale * (item.species === 'oak' ? 1.15 : 0.88);
          sDummy.position.set(opts.x0 + item.lx, item.by + 0.085, opts.z0 + item.lz);
          sDummy.rotation.set(0, item.yaw, 0);
          sDummy.scale.set(radiusScale, 1, radiusScale);
          sDummy.updateMatrix();
          matsArr.set(sDummy.matrix.elements, i * 16);
        }
        opts.instancePool.registerChunkBucket(
          opts.chunkKey,
          'tree_contact_shadows',
          {
            geometry: sharedContactShadowGeo,
            material: sharedContactShadowMat,
            castShadow: false,
            receiveShadow: false,
            renderOrder: 1,
          },
          matsArr,
          plan.trees.length,
          opts.isChunkVisible ? opts.isChunkVisible() : opts.group.visible
        );
      } else {
        const shadowInst = new THREE.InstancedMesh(
          sharedContactShadowGeo,
          sharedContactShadowMat,
          plan.trees.length
        );
        shadowInst.name = 'tree_contact_shadows';
        shadowInst.userData.__sharedTemplateParts = true;
        shadowInst.userData.__isSideDetail = true;
        shadowInst.renderOrder = 1;
        shadowInst.matrixAutoUpdate = false;
        shadowInst.updateMatrix();
        for (let i = 0; i < plan.trees.length; i++) {
          const item = plan.trees[i];
          const radiusScale = item.scale * (item.species === 'oak' ? 1.15 : 0.88);
          sDummy.position.set(item.lx, item.by + 0.085, item.lz);
          sDummy.rotation.set(0, item.yaw, 0);
          sDummy.scale.set(radiusScale, 1, radiusScale);
          sDummy.updateMatrix();
          shadowInst.setMatrixAt(i, sDummy.matrix);
        }
        shadowInst.instanceMatrix.needsUpdate = true;
        shadowInst.computeBoundingSphere();
        opts.group.add(shadowInst);
        opts.onAdded?.(shadowInst as unknown as THREE.Group);
      }
    }
  }

  // 2. Attach harmonized street props via cross-chunk GPU InstancedMesh pool
  if (plan.props.length > 0) {
    const byKey = new Map<StreetPropPlacement['modelKey'], StreetPropPlacement[]>();
    for (let i = 0; i < plan.props.length; i++) {
      const p = plan.props[i];
      let arr = byKey.get(p.modelKey);
      if (!arr) {
        arr = [];
        byKey.set(p.modelKey, arr);
      }
      arr.push(p);
    }

    if (usePool && opts.instancePool && opts.chunkKey) {
      const pool = opts.instancePool;
      const chunkKey = opts.chunkKey;
      for (const [modelKey, items] of byKey.entries()) {
        const axis = items[0].axis;
        const placements = items.map((p) => ({
          x: p.lx,
          y: p.by,
          z: p.lz,
          yaw: p.yaw,
          scaleX: p.targetDim,
          scaleY: p.targetDim,
          scaleZ: p.targetDim,
        }));
        const tplOpts = {
          role: 'prop' as const,
          fitMode: (axis === 'height' ? 'unit_height' : 'unit_length') as 'unit_height' | 'unit_length',
          heightSpanM: 3.0,
          castShadow: allowCastShadow,
          receiveShadow: true,
        };
        void loadGlbInstancedParts(modelKey, tplOpts).then((parts) => {
          if (!parts || parts.length === 0 || opts.group.userData.__chunkDisposed) return;
          const vis = opts.isChunkVisible ? opts.isChunkVisible() : opts.group.visible;
          for (let pi = 0; pi < parts.length; pi++) {
            const part = parts[pi];
            const matArr = packGlbPartWorldMatrices(part, placements, opts.x0, opts.z0);
            pool.registerChunkBucket(
              chunkKey,
              `prop_${modelKey}_p${pi}`,
              {
                geometry: part.geometry,
                material: part.material,
                castShadow: part.castShadow,
                receiveShadow: part.receiveShadow,
              },
              matArr,
              placements.length,
              vis
            );
          }
        });
      }
      return;
    }

    const propGroup = new THREE.Group();
    propGroup.name = 'polyhaven_street_props';
    propGroup.userData.__sharedTemplateParts = true;
    propGroup.userData.__isSideDetail = true;
    opts.group.add(propGroup);

    for (const [modelKey, items] of byKey.entries()) {
      const axis = items[0].axis;
      const placements = items.map((p) => ({
        x: p.lx,
        y: p.by,
        z: p.lz,
        yaw: p.yaw,
        scaleX: p.targetDim,
        scaleY: p.targetDim,
        scaleZ: p.targetDim,
      }));
      void buildInstancedGlbGroup(modelKey, placements, {
        role: 'prop',
        fitMode: axis === 'height' ? 'unit_height' : 'unit_length',
        castShadow: allowCastShadow,
        receiveShadow: true,
      }).then((instGrp) => {
        if (!instGrp || opts.group.userData.__chunkDisposed || !propGroup.parent) return;
        propGroup.add(instGrp);
        opts.onAdded?.(instGrp);
      });
    }
  }
}
