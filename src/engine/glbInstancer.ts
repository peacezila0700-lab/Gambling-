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

export function quantizeTemplateHeightSpan(heightSpanM?: number): number {
  return Math.round(Math.max(3, Math.min(6, heightSpanM ?? 4.5)));
}

export function getGlbTemplateCacheKey(modelKey: ModelKey, opts: GlbTemplateOpts): string {
  return `${modelKey}|${opts.role}|${opts.fitMode ?? 'unit_box'}|${quantizeTemplateHeightSpan(opts.heightSpanM)}|${opts.castShadow ? 1 : 0}|${opts.receiveShadow ? 1 : 0}`;
}

/**
 * Packs world-space 4x4 matrices (`offsetX + p.x, p.y, offsetZ + p.z`) * `part.localMatrix`
 * directly into a contiguous Float32Array for zero-overhead WorldInstancePool uploads.
 */
export function packGlbPartWorldMatrices(
  part: GlbInstancedPart,
  placements: readonly GlbInstancePlacement[],
  offsetX = 0,
  offsetZ = 0
): Float32Array {
  const out = new Float32Array(placements.length * 16);
  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    dummyPos.set(offsetX + p.x, p.y, offsetZ + p.z);
    dummyQuat.setFromAxisAngle(dummyUp, p.yaw);
    dummyScale.set(p.scaleX, p.scaleY, p.scaleZ);
    dummyMat.compose(dummyPos, dummyQuat, dummyScale);
    instanceMat.multiplyMatrices(dummyMat, part.localMatrix);
    out.set(instanceMat.elements, i * 16);
  }
  return out;
}

/**
 * Loads a GLB ONCE, normalizes its bounds to base y=0, harmonizes materials ONCE,
 * and caches its baked part geometries, materials & local matrices for zero-overhead GPU instancing.
 */
export function loadGlbInstancedParts(
  modelKey: ModelKey,
  opts: GlbTemplateOpts
): Promise<GlbInstancedPart[] | null> {
  const qHeight = quantizeTemplateHeightSpan(opts.heightSpanM);
  const key = getGlbTemplateCacheKey(modelKey, opts);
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
      heightSpanM: qHeight,
      castShadow: Boolean(opts.castShadow),
    });

    wrapped.updateMatrixWorld(true);
    const parts: GlbInstancedPart[] = [];
    const mergeBuckets = new Map<string, Array<{ mesh: THREE.Mesh; std: THREE.MeshStandardMaterial }>>();

    const pushRawPart = (mesh: THREE.Mesh, mat: THREE.Material) => {
      mesh.geometry.userData.__sharedInstancedTemplate = true;
      mat.userData.__sharedInstancedTemplate = true;
      parts.push({
        geometry: mesh.geometry,
        material: mat,
        localMatrix: mesh.matrixWorld.clone(),
        castShadow: opts.castShadow ?? mesh.castShadow,
        receiveShadow: opts.receiveShadow ?? true,
      });
    };

    wrapped.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (Array.isArray(obj.material)) return;
      if (!obj.geometry?.attributes?.position) return;

      const mat = obj.material as THREE.Material;
      const isStd = 'isMeshStandardMaterial' in mat && (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial;
      if (!isStd) {
        pushRawPart(obj, mat);
        return;
      }

      const std = mat as THREE.MeshStandardMaterial;
      const matNameLower = (std.name || '').toLowerCase();
      const emissiveSum =
        ((std.emissive?.r ?? 0) + (std.emissive?.g ?? 0) + (std.emissive?.b ?? 0)) * (std.emissiveIntensity ?? 1);
      const isUnmergeable =
        std.transparent ||
        std.opacity < 0.99 ||
        std.alphaTest > 0 ||
        Boolean(std.userData.__hasCustomWorldShader) ||
        matNameLower.includes('glass') ||
        matNameLower.includes('window') ||
        Boolean(std.emissiveMap) ||
        emissiveSum > 0.02;

      if (isUnmergeable) {
        pushRawPart(obj, std);
        return;
      }

      const hasUv = Boolean(obj.geometry.attributes.uv);
      const isUntexturedBuildingStruct =
        opts.role === 'building' && !std.map && !std.roughnessMap && !std.normalMap;
      const surfaceTag = isUntexturedBuildingStruct
        ? 'struct'
        : std.metalness >= 0.55
        ? 'metal'
        : 'matte';
      const bucketKey = `${hasUv ? 'uv1' : 'uv0'}|${std.map?.uuid ?? 'none'}|${std.roughnessMap?.uuid ?? 'none'}|${std.normalMap?.uuid ?? 'none'}|${surfaceTag}|${std.side}`;
      let list = mergeBuckets.get(bucketKey);
      if (!list) {
        list = [];
        mergeBuckets.set(bucketKey, list);
      }
      list.push({ mesh: obj, std });
    });

    for (const [bucketKey, bucket] of mergeBuckets.entries()) {
      if (bucket.length === 1) {
        pushRawPart(bucket[0].mesh, bucket[0].std);
        continue;
      }

      const hasUv = bucketKey.startsWith('uv1|');
      const positions: number[] = [];
      const normals: number[] = [];
      const uvs: number[] = [];
      const colors: number[] = [];

      for (let bi = 0; bi < bucket.length; bi++) {
        const { mesh, std } = bucket[bi];
        const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        if (!g.attributes.normal) {
          g.computeVertexNormals();
        }
        g.applyMatrix4(mesh.matrixWorld);

        const posAttr = g.attributes.position;
        const normAttr = g.attributes.normal;
        const uvAttr = hasUv ? g.attributes.uv : undefined;
        const colAttr = g.attributes.color;
        const vertCount = posAttr.count;
        const mr = std.color.r;
        const mg = std.color.g;
        const mb = std.color.b;

        for (let vi = 0; vi < vertCount; vi++) {
          positions.push(posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi));
          normals.push(normAttr.getX(vi), normAttr.getY(vi), normAttr.getZ(vi));
          if (hasUv) {
            uvs.push(uvAttr ? uvAttr.getX(vi) : 0, uvAttr ? uvAttr.getY(vi) : 0);
          }
          const er = colAttr ? colAttr.getX(vi) : 1;
          const eg = colAttr ? colAttr.getY(vi) : 1;
          const eb = colAttr ? colAttr.getZ(vi) : 1;
          colors.push(mr * er, mg * eg, mb * eb);
        }
        g.dispose();
      }

      const mergedGeo = new THREE.BufferGeometry();
      mergedGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      mergedGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      if (hasUv) {
        mergedGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      }
      mergedGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      mergedGeo.computeBoundingBox();
      mergedGeo.computeBoundingSphere();
      mergedGeo.userData.__sharedInstancedTemplate = true;

      const repSrc = bucket[0].std;
      const repMat = repSrc.clone();
      repMat.onBeforeCompile = repSrc.onBeforeCompile;
      if (repSrc.customProgramCacheKey) {
        repMat.customProgramCacheKey = repSrc.customProgramCacheKey;
      }
      repMat.color.setHex(0xffffff);
      repMat.vertexColors = true;
      repMat.userData = { ...repSrc.userData, __sharedInstancedTemplate: true };
      repMat.needsUpdate = true;

      parts.push({
        geometry: mergedGeo,
        material: repMat,
        localMatrix: new THREE.Matrix4(),
        castShadow: opts.castShadow ?? bucket[0].mesh.castShadow,
        receiveShadow: opts.receiveShadow ?? true,
      });
    }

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
    inst.matrixAutoUpdate = false;
    inst.updateMatrix();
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
