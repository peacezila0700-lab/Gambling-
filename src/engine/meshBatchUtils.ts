import * as THREE from 'three';

function hasSkippedAncestor(
  obj: THREE.Object3D,
  root: THREE.Object3D,
  skip?: ReadonlySet<THREE.Object3D>
): boolean {
  if (!skip || skip.size === 0) return false;
  let cur: THREE.Object3D | null = obj;
  while (cur && cur !== root) {
    if (skip.has(cur)) return true;
    cur = cur.parent;
  }
  return false;
}

function writeNormalAndPos(
  mesh: THREE.Mesh,
  relMat: THREE.Matrix4,
  outPos: Float32Array,
  outNrm: Float32Array,
  outUv: Float32Array | null,
  outCol: Float32Array | null,
  vOff: number,
  tintR = 1,
  tintG = 1,
  tintB = 1
): number {
  const geo = mesh.geometry;
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const nrmAttr = geo.attributes.normal as THREE.BufferAttribute | undefined;
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
  const colAttr = geo.attributes.color as THREE.BufferAttribute | undefined;
  const idxAttr = geo.index;

  const m = relMat.elements;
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

  const count = idxAttr ? idxAttr.count : posAttr.count;
  for (let k = 0; k < count; k++) {
    const vi = idxAttr ? idxAttr.getX(k) : k;
    const px = posAttr.getX(vi);
    const py = posAttr.getY(vi);
    const pz = posAttr.getZ(vi);
    const o3 = vOff * 3;
    outPos[o3] = m0 * px + m4 * py + m8 * pz + m12;
    outPos[o3 + 1] = m1 * px + m5 * py + m9 * pz + m13;
    outPos[o3 + 2] = m2 * px + m6 * py + m10 * pz + m14;

    if (nrmAttr) {
      const nx = nrmAttr.getX(vi);
      const ny = nrmAttr.getY(vi);
      const nz = nrmAttr.getZ(vi);
      const wx = n00 * nx + n01 * ny + n02 * nz;
      const wy = n10 * nx + n11 * ny + n12 * nz;
      const wz = n20 * nx + n21 * ny + n22 * nz;
      const invLen = 1 / Math.max(1e-6, Math.hypot(wx, wy, wz));
      outNrm[o3] = wx * invLen;
      outNrm[o3 + 1] = wy * invLen;
      outNrm[o3 + 2] = wz * invLen;
    } else {
      outNrm[o3] = 0;
      outNrm[o3 + 1] = 1;
      outNrm[o3 + 2] = 0;
    }

    if (outUv) {
      const o2 = vOff * 2;
      if (uvAttr) {
        outUv[o2] = uvAttr.getX(vi);
        outUv[o2 + 1] = uvAttr.getY(vi);
      } else {
        outUv[o2] = 0;
        outUv[o2 + 1] = 0;
      }
    }

    if (outCol) {
      const er = colAttr ? colAttr.getX(vi) : 1;
      const eg = colAttr ? colAttr.getY(vi) : 1;
      const eb = colAttr ? colAttr.getZ(vi) : 1;
      outCol[o3] = er * tintR;
      outCol[o3 + 1] = eg * tintG;
      outCol[o3 + 2] = eb * tintB;
    }
    vOff++;
  }
  return vOff;
}

function collectCandidateMeshes(
  root: THREE.Object3D,
  recursive: boolean,
  skip?: ReadonlySet<THREE.Object3D>
): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  const visit = (obj: THREE.Object3D) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj instanceof THREE.InstancedMesh || obj instanceof THREE.SkinnedMesh) return;
    if (obj.userData.dynamic || obj.userData.skipBatch) return;
    if (Array.isArray(obj.material)) return;
    if (hasSkippedAncestor(obj, root, skip)) return;
    const posAttr = obj.geometry?.attributes?.position;
    if (!posAttr) return;
    out.push(obj);
  };
  if (recursive) {
    root.traverse((obj) => {
      if (obj !== root) visit(obj);
    });
  } else {
    for (let i = 0; i < root.children.length; i++) {
      visit(root.children[i]);
    }
  }
  return out;
}

function pruneEmptyIntermediateGroups(root: THREE.Object3D, skip?: ReadonlySet<THREE.Object3D>): void {
  for (let i = root.children.length - 1; i >= 0; i--) {
    const child = root.children[i];
    if (child instanceof THREE.Group && !child.userData.dynamic && !skip?.has(child)) {
      pruneEmptyIntermediateGroups(child, skip);
      if (child.children.length === 0) {
        root.remove(child);
      }
    }
  }
}

/**
 * Merges static meshes sharing the exact same material, shadow flags, renderOrder, and attribute layout
 * into ONE BufferGeometry per bucket in `root`'s local coordinate space.
 * Returns the net number of draw calls eliminated.
 */
export function batchGroupMeshesByMaterial(
  root: THREE.Object3D,
  opts?: {
    skip?: ReadonlySet<THREE.Object3D>;
    recursive?: boolean;
    trackGeo?: <T extends THREE.BufferGeometry>(g: T) => T;
    disposeSourceGeos?: boolean;
  }
): number {
  const recursive = opts?.recursive !== false;
  const candidates = collectCandidateMeshes(root, recursive, opts?.skip);
  if (candidates.length < 2) return 0;

  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();
  const relMat = new THREE.Matrix4();

  interface Bucket {
    mat: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    renderOrder: number;
    hasUv: boolean;
    hasColor: boolean;
    meshes: THREE.Mesh[];
    totalVerts: number;
  }

  const buckets = new Map<string, Bucket>();
  for (let i = 0; i < candidates.length; i++) {
    const mesh = candidates[i];
    const geo = mesh.geometry;
    const vCount = geo.index ? geo.index.count : geo.attributes.position.count;
    if (vCount <= 0) continue;
    const hasUv = Boolean(geo.attributes.uv);
    const hasColor = Boolean(geo.attributes.color);
    const mat = mesh.material as THREE.Material;
    const key = `${mat.id}_${mesh.castShadow ? 1 : 0}_${mesh.receiveShadow ? 1 : 0}_${mesh.renderOrder}_${hasUv ? 1 : 0}_${hasColor ? 1 : 0}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        mat,
        castShadow: mesh.castShadow,
        receiveShadow: mesh.receiveShadow,
        renderOrder: mesh.renderOrder,
        hasUv,
        hasColor,
        meshes: [],
        totalVerts: 0,
      };
      buckets.set(key, bucket);
    }
    bucket.meshes.push(mesh);
    bucket.totalVerts += vCount;
  }

  const mergedMeshes: THREE.Mesh[] = [];
  const meshesToRemove: THREE.Mesh[] = [];

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 2 || bucket.totalVerts <= 0) continue;
    const outPos = new Float32Array(bucket.totalVerts * 3);
    const outNrm = new Float32Array(bucket.totalVerts * 3);
    const outUv = bucket.hasUv ? new Float32Array(bucket.totalVerts * 2) : null;
    const outCol = bucket.hasColor ? new Float32Array(bucket.totalVerts * 3) : null;

    let vOff = 0;
    for (let mi = 0; mi < bucket.meshes.length; mi++) {
      const mesh = bucket.meshes[mi];
      relMat.multiplyMatrices(invRoot, mesh.matrixWorld);
      vOff = writeNormalAndPos(mesh, relMat, outPos, outNrm, outUv, outCol, vOff);
      meshesToRemove.push(mesh);
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(outNrm, 3));
    if (outUv) merged.setAttribute('uv', new THREE.BufferAttribute(outUv, 2));
    if (outCol) merged.setAttribute('color', new THREE.BufferAttribute(outCol, 3));
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    opts?.trackGeo?.(merged);

    const batched = new THREE.Mesh(merged, bucket.mat);
    batched.castShadow = bucket.castShadow;
    batched.receiveShadow = bucket.receiveShadow;
    batched.renderOrder = bucket.renderOrder;
    mergedMeshes.push(batched);
  }

  if (mergedMeshes.length === 0) return 0;

  for (let i = 0; i < meshesToRemove.length; i++) {
    const m = meshesToRemove[i];
    m.parent?.remove(m);
    if (opts?.disposeSourceGeos && !m.geometry.userData.__sharedInstancedTemplate) {
      m.geometry.dispose();
    }
  }
  if (recursive) {
    pruneEmptyIntermediateGroups(root, opts?.skip);
  }
  for (let i = 0; i < mergedMeshes.length; i++) {
    root.add(mergedMeshes[i]);
  }
  return meshesToRemove.length - mergedMeshes.length;
}

/**
 * Collapses static untextured opaque non-emissive `MeshStandardMaterial` meshes under `root`
 * into ONE vertex-colored mesh sharing `vertexColorMat`, baking each mesh's color & local transform.
 */
export function mergeUntexturedStaticMeshesWithVertexColors(
  root: THREE.Object3D,
  vertexColorMat: THREE.Material,
  opts?: {
    skip?: ReadonlySet<THREE.Object3D>;
    skipMaterials?: ReadonlySet<THREE.Material>;
    recursive?: boolean;
    castShadow?: boolean;
    receiveShadow?: boolean;
    trackGeo?: <T extends THREE.BufferGeometry>(g: T) => T;
    disposeSourceGeos?: boolean;
  }
): THREE.Mesh | null {
  const recursive = opts?.recursive !== false;
  const candidates = collectCandidateMeshes(root, recursive, opts?.skip);
  if (candidates.length < 2) return null;

  const bucket: Array<{ mesh: THREE.Mesh; std: THREE.MeshStandardMaterial; vCount: number }> = [];
  let totalVerts = 0;

  for (let i = 0; i < candidates.length; i++) {
    const mesh = candidates[i];
    const mat = mesh.material as THREE.Material;
    if (opts?.skipMaterials?.has(mat)) continue;
    if (!('isMeshStandardMaterial' in mat) || !(mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
      continue;
    }
    const std = mat as THREE.MeshStandardMaterial;
    if (std.map || std.normalMap || std.roughnessMap || std.emissiveMap) continue;
    if (std.transparent || std.opacity < 0.99) continue;
    if (std.userData.__hasCustomWorldShader) continue;
    const emSum =
      ((std.emissive?.r ?? 0) + (std.emissive?.g ?? 0) + (std.emissive?.b ?? 0)) *
      (std.emissiveIntensity ?? 1);
    if (emSum > 0.02) continue;

    const geo = mesh.geometry;
    const vCount = geo.index ? geo.index.count : geo.attributes.position.count;
    if (vCount <= 0) continue;
    bucket.push({ mesh, std, vCount });
    totalVerts += vCount;
  }

  if (bucket.length < 2 || totalVerts <= 0) return null;

  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();
  const relMat = new THREE.Matrix4();

  const outPos = new Float32Array(totalVerts * 3);
  const outNrm = new Float32Array(totalVerts * 3);
  const outCol = new Float32Array(totalVerts * 3);

  let vOff = 0;
  for (let i = 0; i < bucket.length; i++) {
    const { mesh, std } = bucket[i];
    relMat.multiplyMatrices(invRoot, mesh.matrixWorld);
    vOff = writeNormalAndPos(
      mesh,
      relMat,
      outPos,
      outNrm,
      null,
      outCol,
      vOff,
      std.color.r,
      std.color.g,
      std.color.b
    );
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(outNrm, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(outCol, 3));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  opts?.trackGeo?.(merged);

  for (let i = 0; i < bucket.length; i++) {
    const m = bucket[i].mesh;
    m.parent?.remove(m);
    if (opts?.disposeSourceGeos && !m.geometry.userData.__sharedInstancedTemplate) {
      m.geometry.dispose();
    }
  }
  if (recursive) {
    pruneEmptyIntermediateGroups(root, opts?.skip);
  }

  const mergedMesh = new THREE.Mesh(merged, vertexColorMat);
  mergedMesh.castShadow = opts?.castShadow ?? false;
  mergedMesh.receiveShadow = opts?.receiveShadow ?? false;
  root.add(mergedMesh);
  return mergedMesh;
}
