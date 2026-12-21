import * as THREE from 'three';
import { assetLibrary, ModelKey, normalizeGltfRoot } from './assetLibrary';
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
}

export interface RealisticTreeTemplates {
  oak: EzTreeTemplate;
  ash: EzTreeTemplate;
}

let cachedTreeTemplates: RealisticTreeTemplates | null = null;
let treeTemplatesPromise: Promise<RealisticTreeTemplates | null> | null = null;

function buildNormalizedTreeTemplate(
  TreeCtor: new () => {
    loadPreset: (name: string) => void;
    branchesMesh: THREE.Mesh;
    leavesMesh: THREE.Mesh;
  },
  presetName: string,
  targetHeightM: number
): EzTreeTemplate | null {
  try {
    const tree = new TreeCtor();
    tree.loadPreset(presetName);

    const bGeo = tree.branchesMesh.geometry?.clone();
    const lGeo = tree.leavesMesh.geometry?.clone();
    if (!bGeo || !lGeo) return null;

    bGeo.computeBoundingBox();
    lGeo.computeBoundingBox();

    const combined = new THREE.Box3();
    if (bGeo.boundingBox) combined.union(bGeo.boundingBox);
    if (lGeo.boundingBox) combined.union(lGeo.boundingBox);

    const rawHeight = Math.max(0.5, combined.max.y - combined.min.y);
    const scale = targetHeightM / rawHeight;
    const minY = combined.min.y;

    const mtx = new THREE.Matrix4().makeTranslation(0, -minY, 0);
    const sMtx = new THREE.Matrix4().makeScale(scale, scale, scale);
    mtx.premultiply(sMtx);

    bGeo.applyMatrix4(mtx);
    lGeo.applyMatrix4(mtx);
    bGeo.computeBoundingSphere();
    lGeo.computeBoundingSphere();

    const bMatRaw = Array.isArray(tree.branchesMesh.material)
      ? tree.branchesMesh.material[0]
      : tree.branchesMesh.material;
    const lMatRaw = Array.isArray(tree.leavesMesh.material)
      ? tree.leavesMesh.material[0]
      : tree.leavesMesh.material;

    const branchesMat = (bMatRaw?.clone() ??
      new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.92 })) as THREE.Material;
    const leavesMat = (lMatRaw?.clone() ??
      new THREE.MeshStandardMaterial({ color: 0x3b6e35, roughness: 0.78 })) as THREE.Material;

    if ('alphaTest' in leavesMat) {
      (leavesMat as THREE.MeshStandardMaterial).alphaTest = 0.42;
      (leavesMat as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
      (leavesMat as THREE.MeshStandardMaterial).depthWrite = true;
    }

    tree.branchesMesh.geometry?.dispose();
    tree.leavesMesh.geometry?.dispose();

    return {
      branchesGeo: bGeo,
      branchesMat,
      leavesGeo: lGeo,
      leavesMat,
    };
  } catch (err) {
    console.warn(`[RealisticFoliage] Failed building ez-tree preset ${presetName}:`, err);
    return null;
  }
}

/**
 * Browser-only lazy loader for `@dgreenheck/ez-tree`.
 * Never imported at top level so Node.js unit tests never trigger TextureLoader/document errors.
 */
export function loadEzTreeTemplates(): Promise<RealisticTreeTemplates | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  if (cachedTreeTemplates) return Promise.resolve(cachedTreeTemplates);
  if (treeTemplatesPromise) return treeTemplatesPromise;

  treeTemplatesPromise = (async () => {
    try {
      const mod = await import('@dgreenheck/ez-tree');
      const TreeCtor = mod.Tree as unknown as new () => {
        loadPreset: (name: string) => void;
        branchesMesh: THREE.Mesh;
        leavesMesh: THREE.Mesh;
      };
      const oak = buildNormalizedTreeTemplate(TreeCtor, 'Oak Small', 8.8);
      const ash = buildNormalizedTreeTemplate(TreeCtor, 'Ash Small', 9.4);
      if (!oak || !ash) return null;
      cachedTreeTemplates = { oak, ash };
      return cachedTreeTemplates;
    } catch (err) {
      console.warn('[RealisticFoliage] Could not initialize @dgreenheck/ez-tree:', err);
      return null;
    }
  })();

  return treeTemplatesPromise;
}

export interface StreetPropPlacement {
  modelKey: Extract<ModelKey, 'prop_bench' | 'prop_trash_can' | 'prop_hydrant' | 'prop_barrier'>;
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
  const maxTrees = isSoftwareGl ? 5 : inCoreCity ? 14 : 10;
  const maxProps = isSoftwareGl ? 4 : Math.abs(cx) <= 1 && Math.abs(cz) <= 1 ? 12 : 0;

  const rand = hashChunkSeed(cx + 31, cz - 19, 77);

  // 0. Curated hero boulevard framing at Victory Monument CBD spawn (rx=0, z=56..178)
  // so frame 1 immediately showcases branching ez-tree shade trees + photogrammetry street props!
  if (cx === 0 && cz === 0) {
    const heroTreeZ = [58, 86, 114, 144, 174];
    for (const wz of heroTreeZ) {
      for (const side of [-1, 1] as const) {
        const wx = side * 17.6;
        if (hitsAnyCollider(wx, wz, 2.2, colliders)) continue;
        if (isProtectedLandmarkOrHome(wx, wz, 2)) continue;
        const rq = queryMegaRoadField(wx, wz, 0);
        if (rq.onRoad || rq.surfaceType === 'water') continue;
        trees.push({
          lx: wx - x0,
          by: rq.groundY - 0.06,
          lz: wz - z0,
          yaw: rand() * Math.PI * 2,
          scale: 0.94 + rand() * 0.24,
          species: side > 0 ? 'oak' : 'ash',
        });
      }
    }
    const heroProps: Array<{
      key: StreetPropPlacement['modelKey'];
      wx: number;
      wz: number;
      yaw: number;
      dim: number;
      axis: 'length' | 'height';
    }> = [
      { key: 'prop_bench', wx: -15.2, wz: 90, yaw: Math.PI * 0.5, dim: 1.85, axis: 'length' },
      { key: 'prop_trash_can', wx: -15.2, wz: 92.2, yaw: Math.PI * 0.5, dim: 0.96, axis: 'height' },
      { key: 'prop_hydrant', wx: 15.0, wz: 107, yaw: -Math.PI * 0.5, dim: 0.88, axis: 'height' },
      { key: 'prop_bench', wx: 15.2, wz: 122, yaw: -Math.PI * 0.5, dim: 1.85, axis: 'length' },
      { key: 'prop_trash_can', wx: 15.2, wz: 124.2, yaw: -Math.PI * 0.5, dim: 0.96, axis: 'height' },
      { key: 'prop_hydrant', wx: -15.0, wz: 129, yaw: Math.PI * 0.5, dim: 0.88, axis: 'height' },
      { key: 'prop_barrier', wx: 15.4, wz: 76, yaw: 0, dim: 2.15, axis: 'length' },
      { key: 'prop_bench', wx: -15.2, wz: 72, yaw: Math.PI * 0.5, dim: 1.85, axis: 'length' },
    ];
    for (const hp of heroProps) {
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
  const step = 48;
  const half = CHUNK_SIZE_M * 0.5 - 18;
  for (let lx = -half; lx <= half && trees.length < maxTrees; lx += step) {
    for (let lz = -half; lz <= half && trees.length < maxTrees; lz += step) {
      const jitterX = (rand() - 0.5) * 20;
      const jitterZ = (rand() - 0.5) * 20;
      const wx = x0 + lx + jitterX;
      const wz = z0 + lz + jitterZ;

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
    const inCbd = Math.max(Math.abs(x0), Math.abs(z0)) < CBD_HALF_EXTENT_M;
    const spacing = inCbd ? CBD_BLOCK_SPACING_M : SUBURB_BLOCK_SPACING_M;
    const minWorldX = x0 - CHUNK_SIZE_M * 0.5 + 16;
    const maxWorldX = x0 + CHUNK_SIZE_M * 0.5 - 16;
    const minWorldZ = z0 - CHUNK_SIZE_M * 0.5 + 16;
    const maxWorldZ = z0 + CHUNK_SIZE_M * 0.5 - 16;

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

        const branchInst = new THREE.InstancedMesh(tpl.branchesGeo, tpl.branchesMat, subset.length);
        const leafInst = new THREE.InstancedMesh(tpl.leavesGeo, tpl.leavesMat, subset.length);

        for (let i = 0; i < subset.length; i++) {
          const item = subset[i];
          dummy.position.set(item.lx, item.by, item.lz);
          dummy.rotation.set(0, item.yaw, 0);
          dummy.scale.setScalar(item.scale);
          dummy.updateMatrix();
          branchInst.setMatrixAt(i, dummy.matrix);
          leafInst.setMatrixAt(i, dummy.matrix);
        }
        branchInst.instanceMatrix.needsUpdate = true;
        leafInst.instanceMatrix.needsUpdate = true;
        branchInst.castShadow = !opts.isSoftwareGl;
        branchInst.receiveShadow = !opts.isSoftwareGl;
        leafInst.castShadow = !opts.isSoftwareGl;
        leafInst.receiveShadow = !opts.isSoftwareGl;
        branchInst.computeBoundingSphere();
        leafInst.computeBoundingSphere();

        addedGroup.add(branchInst, leafInst);
      }

      if (addedGroup.children.length > 0) {
        opts.group.add(addedGroup);
        opts.onAdded?.(addedGroup);
      }
    });
  }

  // 2. Attach real photogrammetry Poly Haven CC0 street props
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
          wrapper.traverse((child) => {
            const m = child as THREE.Mesh;
            if (m.isMesh) {
              m.castShadow = !opts.isSoftwareGl;
              m.receiveShadow = !opts.isSoftwareGl;
            }
          });
          propGroup.add(wrapper);
          opts.onAdded?.(wrapper);
        });
      }
    });
  }
}
