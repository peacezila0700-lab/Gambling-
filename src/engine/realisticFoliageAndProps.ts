import * as THREE from 'three';
import { assetLibrary, ModelKey, normalizeGltfRoot } from './assetLibrary';
import { harmonizeStylizedObject } from './stylizedMaterialPass';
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

/**
 * Loads Semi-Stylized Blender 4.0 tree templates (`tree_rain_tree` + `tree_bougainvillea`)
 * directly from assetLibrary instead of the heavy 3.99 MB `@dgreenheck/ez-tree` generator.
 */
function extractMergedTreeTemplate(
  root: THREE.Object3D,
  targetHeightM: number
): EzTreeTemplate | null {
  harmonizeStylizedObject(root, { role: 'foliage' });
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const rawHeight = Math.max(0.5, box.max.y - box.min.y);
  const scale = targetHeightM / rawHeight;
  const minY = box.min.y;
  const xform = new THREE.Matrix4().makeTranslation(0, -minY, 0);
  xform.premultiply(new THREE.Matrix4().makeScale(scale, scale, scale));

  const parts: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material }> = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!mat) return;
    const g = mesh.geometry.clone();
    g.applyMatrix4(mesh.matrixWorld);
    g.applyMatrix4(xform);
    g.computeBoundingSphere();
    parts.push({ geo: g, mat });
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
      const oak = rainLoaded ? extractMergedTreeTemplate(rainLoaded.root, 9.2) : null;
      const ash = bougLoaded ? extractMergedTreeTemplate(bougLoaded.root, 7.6) : null;
      if (!oak && !ash) return null;
      cachedTreeTemplates = {
        oak: oak ?? ash!,
        ash: ash ?? oak!,
      };
      return cachedTreeTemplates;
    } catch (err) {
      console.warn('[RealisticFoliage] Could not load Blender stylized tree GLBs:', err);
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
  isSoftwareGl: boolean
): {
  trees: RealisticTreePlacement[];
  props: StreetPropPlacement[];
} {
  const trees: RealisticTreePlacement[] = [];
  const props: StreetPropPlacement[] = [];

  const inCoreCity = Math.abs(cx) <= 2 && Math.abs(cz) <= 2;
  const maxTrees = isSoftwareGl ? 10 : inCoreCity ? 14 : 10;
  const maxProps = isSoftwareGl ? 4 : Math.abs(cx) <= 1 && Math.abs(cz) <= 1 ? 12 : 0;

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
  onAdded?: (added: THREE.Group) => void;
}): void {
  if (typeof window === 'undefined') return;

  const plan = planChunkRealisticFoliageAndProps(
    opts.cx,
    opts.cz,
    opts.x0,
    opts.z0,
    opts.colliders,
    opts.isSoftwareGl
  );

  // 1. Attach instanced ez-tree branching urban shade trees
  if (plan.trees.length > 0) {
    void loadEzTreeTemplates().then((templates) => {
      if (!templates || opts.group.userData.__chunkDisposed) return;

      const addedGroup = new THREE.Group();
      addedGroup.name = 'realistic_ez_trees';
      const dummy = new THREE.Object3D();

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
          inst.castShadow = !opts.isSoftwareGl;
          inst.receiveShadow = !opts.isSoftwareGl;
          inst.computeBoundingSphere();
          addedGroup.add(inst);
        }
      }

      if (addedGroup.children.length > 0) {
        opts.group.add(addedGroup);
        opts.onAdded?.(addedGroup);
      }
    });
  }

  // 2. Attach harmonized street props (Poly Haven + Bangkok street-food stalls)
  if (plan.props.length > 0) {
    const propGroup = new THREE.Group();
    propGroup.name = 'polyhaven_street_props';
    opts.group.add(propGroup);

    const uniqueKeys = Array.from(new Set(plan.props.map((p) => p.modelKey)));
    void Promise.all(uniqueKeys.map((k) => assetLibrary.loadGltf(k))).then(() => {
      if (opts.group.userData.__chunkDisposed) return;

      for (let i = 0; i < plan.props.length; i++) {
        const p = plan.props[i];
        void assetLibrary.cloneModel(p.modelKey, false).then((loaded) => {
          if (!loaded || opts.group.userData.__chunkDisposed) return;
          const wrapper = normalizeGltfRoot(loaded.root, p.targetDim, p.axis);
          wrapper.position.set(p.lx, p.by, p.lz);
          wrapper.rotation.y = p.yaw;
          harmonizeStylizedObject(wrapper, { role: 'prop', castShadow: !opts.isSoftwareGl });
          propGroup.add(wrapper);
          opts.onAdded?.(wrapper);
        });
      }
    });
  }
}
