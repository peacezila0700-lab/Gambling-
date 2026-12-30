import * as THREE from 'three';
import { assetLibrary, ModelKey, normalizeGltfRoot, normalizeGltfToBox } from './assetLibrary';
import { harmonizeStylizedObject } from './stylizedMaterialPass';

export interface GlbInstancedPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  localMatrix: THREE.Matrix4;
  castShadow: boolean;
  receiveShadow: boolean;
}

export interface GlbInstancePlacement {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
}

export interface GlbTemplateOpts {
  /** Role passed once to harmonizeStylizedObject */
  role: 'building' | 'landmark' | 'prop';
  /** Height span used for stylized base-to-mid AO shading */
  heightSpanM?: number;
  /** Optional canonical fit mode: unit box [1,1,1] (for per-instance w,h,d scaling) or root targetDim */
  fitMode?: 'unit_box' | 'unit_length' | 'unit_height';
  castShadow?: boolean;
  receiveShadow?: boolean;
}

const templateCache = new Map<string, Promise<GlbInstancedPart[] | null>>();
const dummyMat = new THREE.Matrix4();
const dummyPos = new THREE.Vector3();
const dummyQuat = new THREE.Quaternion();
const dummyScale = new THREE.Vector3();
const dummyUp = new THREE.Vector3(0, 1, 0);
const instanceMat = new THREE.Matrix4();

function getTemplateCacheKey(modelKey: ModelKey, opts: GlbTemplateOpts): string {
  return `${modelKey}|${opts.role}|${opts.fitMode ?? 'unit_box'}|${Math.round((opts.heightSpanM ?? 6) * 10)}|${opts.castShadow ? 1 : 0}|${opts.receiveShadow ? 1 : 0}`;
}

/**
 * Loads a GLB ONCE, normalizes its bounds to base y=0, harmonizes materials ONCE,
 * and caches its baked part geometries, materials & local matrices for zero-overhead GPU instancing.
 */
export function loadGlbInstancedParts(
  modelKey: ModelKey,
  opts: GlbTemplateOpts
): Promise<GlbInstancedPart[] | null> {
  const key = getTemplateCacheKey(modelKey, opts);
  const existing = templateCache.get(key);
  if (existing) return existing;

  const p = assetLibrary.loadGltf(modelKey).then((raw) => {
    if (!raw) return null;
    const clone = raw.scene.clone(true);
    const fitMode = opts.fitMode ?? 'unit_box';
    let wrapped: THREE.Group;
    if (fitMode === 'unit_length') {
      wrapped = normalizeGltfRoot(clone, 1.0, 'length');
    } else if (fitMode === 'unit_height') {
      wrapped = normalizeGltfRoot(clone, 1.0, 'height');
    } else {
      // Exact unit 1×1×1 box grounded at y=0 so each instance can specify exact (w, h, d)!
      wrapped = normalizeGltfToBox(clone, 1.0, 1.0, 1.0);
    }

    harmonizeStylizedObject(wrapped, {
      role: opts.role,
      heightSpanM: opts.heightSpanM ?? 6.0,
      castShadow: Boolean(opts.castShadow),
    });

    wrapped.updateMatrixWorld(true);
    const parts: GlbInstancedPart[] = [];
    wrapped.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (Array.isArray(obj.material)) return;
      if (!obj.geometry?.attributes?.position) return;

      // Ensure geometries do NOT get accidentally disposed when chunks unload
      obj.geometry.userData.__sharedInstancedTemplate = true;
      const mat = obj.material as THREE.Material;
      mat.userData.__sharedInstancedTemplate = true;

      parts.push({
        geometry: obj.geometry,
        material: mat,
        localMatrix: obj.matrixWorld.clone(),
        castShadow: opts.castShadow ?? obj.castShadow,
        receiveShadow: opts.receiveShadow ?? true,
      });
    });

    return parts.length > 0 ? parts : null;
  });

  templateCache.set(key, p);
  return p;
}

/**
 * Builds ONE THREE.Group containing ONE InstancedMesh per part/material of `modelKey`.
 * Collapses N identical buildings or street props (e.g. 40 shophouses -> 4-5 draw calls total!).
 *
 * All InstancedMesh instances are marked `userData.__sharedTemplateParts = true` so chunk disposal
 * frees only the instance matrix buffers without destroying the cached template geometry/material!
 */
export async function buildInstancedGlbGroup(
  modelKey: ModelKey,
  placements: readonly GlbInstancePlacement[],
  opts: GlbTemplateOpts
): Promise<THREE.Group | null> {
  if (placements.length === 0) return null;
  const parts = await loadGlbInstancedParts(modelKey, opts);
  if (!parts || parts.length === 0) return null;

  const group = new THREE.Group();
  group.name = `inst_${modelKey}`;
  group.userData.__sharedTemplateParts = true;

  for (let pi = 0; pi < parts.length; pi++) {
    const part = parts[pi];
    const inst = new THREE.InstancedMesh(part.geometry, part.material, placements.length);
    inst.castShadow = part.castShadow;
    inst.receiveShadow = part.receiveShadow;
    inst.userData.__sharedTemplateParts = true;
    inst.userData.skipBatch = true;

    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      dummyPos.set(p.x, p.y, p.z);
      dummyQuat.setFromAxisAngle(dummyUp, p.yaw);
      dummyScale.set(p.scaleX, p.scaleY, p.scaleZ);
      dummyMat.compose(dummyPos, dummyQuat, dummyScale);
      instanceMat.multiplyMatrices(dummyMat, part.localMatrix);
      inst.setMatrixAt(i, instanceMat);
    }

    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }

  return group;
}

/**
 * Clears cached template entries (useful only for tests or full engine reset).
 */
export function clearGlbInstancerCache(): void {
  templateCache.clear();
}
