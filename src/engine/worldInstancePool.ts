import * as THREE from 'three';

export interface PooledInstanceMeta {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
  renderOrder?: number;
}

interface ChunkBucketEntry {
  matrices: Float32Array;
  count: number;
  inRange: boolean;
  inFrustum: boolean;
}

interface PoolBucketState {
  meta: PooledInstanceMeta;
  mesh: THREE.InstancedMesh | null;
  capacity: number;
  chunks: Map<string, ChunkBucketEntry>;
}

/**
 * Cross-Chunk GPU Instancing Pool.
 * Aggregates identical geometries/materials across all visible world chunks into
 * ONE InstancedMesh per poolKey directly under `worldRoot`, slashing draw calls
 * without removing or reducing any buildings, trees, palms, streetlamps, or props.
 *
 * NOTE: All matrices passed into `registerChunkBucket` must be in `worldRoot` space
 * (i.e. chunk world offset `(x0, 0, z0)` baked into the 4x4 matrix).
 */
export class WorldInstancePool {
  private readonly parentGroup: THREE.Group;
  private readonly onMeshCreated?: (mesh: THREE.InstancedMesh) => void;
  private readonly pools = new Map<string, PoolBucketState>();
  private readonly chunkToPoolKeys = new Map<string, Set<string>>();
  private readonly chunkFrustumVisible = new Map<string, boolean>();
  private readonly dirtyPools = new Set<string>();

  constructor(
    parentGroup: THREE.Group,
    onMeshCreated?: (mesh: THREE.InstancedMesh) => void
  ) {
    this.parentGroup = parentGroup;
    this.onMeshCreated = onMeshCreated;
  }

  public registerChunkBucket(
    chunkKey: string,
    poolKey: string,
    meta: PooledInstanceMeta,
    matrices: Float32Array,
    count: number,
    visible: boolean
  ): void {
    if (count <= 0 || matrices.length < count * 16) return;

    let pool = this.pools.get(poolKey);
    if (!pool) {
      pool = {
        meta,
        mesh: null,
        capacity: 0,
        chunks: new Map(),
      };
      this.pools.set(poolKey, pool);
    }

    pool.chunks.set(chunkKey, {
      matrices,
      count,
      inRange: visible,
      inFrustum: this.chunkFrustumVisible.get(chunkKey) ?? true,
    });

    let keys = this.chunkToPoolKeys.get(chunkKey);
    if (!keys) {
      keys = new Set();
      this.chunkToPoolKeys.set(chunkKey, keys);
    }
    keys.add(poolKey);
    this.dirtyPools.add(poolKey);
  }

  public setChunkVisible(chunkKey: string, visible: boolean): void {
    const keys = this.chunkToPoolKeys.get(chunkKey);
    if (!keys) return;
    for (const poolKey of keys) {
      const pool = this.pools.get(poolKey);
      if (!pool) continue;
      const entry = pool.chunks.get(chunkKey);
      if (!entry || entry.inRange === visible) continue;
      entry.inRange = visible;
      this.dirtyPools.add(poolKey);
    }
  }

  public setChunkFrustumVisible(chunkKey: string, inFrustum: boolean): void {
    this.chunkFrustumVisible.set(chunkKey, inFrustum);
    const keys = this.chunkToPoolKeys.get(chunkKey);
    if (!keys) return;
    for (const poolKey of keys) {
      const pool = this.pools.get(poolKey);
      if (!pool) continue;
      const entry = pool.chunks.get(chunkKey);
      if (!entry || entry.inFrustum === inFrustum) continue;
      entry.inFrustum = inFrustum;
      if (entry.inRange) {
        this.dirtyPools.add(poolKey);
      }
    }
  }

  public removeChunkBucket(chunkKey: string, poolKey: string): void {
    const pool = this.pools.get(poolKey);
    if (pool && pool.chunks.delete(chunkKey)) {
      this.dirtyPools.add(poolKey);
    }
    const keys = this.chunkToPoolKeys.get(chunkKey);
    if (keys) {
      keys.delete(poolKey);
      if (keys.size === 0) {
        this.chunkToPoolKeys.delete(chunkKey);
      }
    }
  }

  public removeChunk(chunkKey: string): void {
    this.chunkFrustumVisible.delete(chunkKey);
    const keys = this.chunkToPoolKeys.get(chunkKey);
    if (!keys) return;
    for (const poolKey of keys) {
      const pool = this.pools.get(poolKey);
      if (!pool) continue;
      if (pool.chunks.delete(chunkKey)) {
        this.dirtyPools.add(poolKey);
      }
    }
    this.chunkToPoolKeys.delete(chunkKey);
  }

  public flushDirty(maxPools?: number): number {
    if (this.dirtyPools.size === 0) return 0;
    const limit = maxPools !== undefined ? Math.max(1, maxPools) : this.dirtyPools.size;
    let flushed = 0;

    for (const poolKey of Array.from(this.dirtyPools)) {
      if (flushed >= limit) break;
      this.dirtyPools.delete(poolKey);
      const pool = this.pools.get(poolKey);
      if (!pool) continue;

      let total = 0;
      for (const entry of pool.chunks.values()) {
        if (entry.inRange && entry.inFrustum) total += entry.count;
      }

      if (total === 0) {
        if (pool.mesh) {
          pool.mesh.count = 0;
          pool.mesh.visible = false;
        }
        flushed++;
        continue;
      }

      if (!pool.mesh || total > pool.capacity) {
        const nextCap = Math.max(total, Math.ceil(total * 1.4));
        const nextMesh = new THREE.InstancedMesh(
          pool.meta.geometry,
          pool.meta.material,
          nextCap
        );
        nextMesh.castShadow = pool.meta.castShadow;
        nextMesh.receiveShadow = pool.meta.receiveShadow;
        nextMesh.renderOrder = pool.meta.renderOrder ?? 0;
        nextMesh.frustumCulled = false;
        nextMesh.matrixAutoUpdate = false;
        nextMesh.updateMatrix();
        nextMesh.userData.__sharedTemplateParts = true;
        nextMesh.userData.skipBatch = true;
        nextMesh.name = `pool_${poolKey}`;

        if (pool.mesh) {
          this.parentGroup.remove(pool.mesh);
          // Only releases the old instanceMatrix GPU buffer; shared template geo/mat stay alive!
          pool.mesh.dispose();
        }
        pool.mesh = nextMesh;
        pool.capacity = nextCap;
        this.parentGroup.add(nextMesh);
        this.onMeshCreated?.(nextMesh);
      }

      const destArr = pool.mesh.instanceMatrix.array as Float32Array;
      let writeFloatOffset = 0;
      for (const entry of pool.chunks.values()) {
        if (!entry.inRange || !entry.inFrustum || entry.count <= 0) continue;
        const floatCount = entry.count * 16;
        destArr.set(entry.matrices.subarray(0, floatCount), writeFloatOffset);
        writeFloatOffset += floatCount;
      }

      pool.mesh.count = total;
      pool.mesh.visible = true;
      pool.mesh.instanceMatrix.needsUpdate = true;
      flushed++;
    }

    return flushed;
  }

  public getDirtyPoolCount(): number {
    return this.dirtyPools.size;
  }

  public getStats(): { poolCount: number; activeInstances: number } {
    let activeInstances = 0;
    for (const pool of this.pools.values()) {
      if (pool.mesh && pool.mesh.visible) {
        activeInstances += pool.mesh.count;
      }
    }
    return { poolCount: this.pools.size, activeInstances };
  }

  public dispose(): void {
    for (const pool of this.pools.values()) {
      if (pool.mesh) {
        this.parentGroup.remove(pool.mesh);
        // Never dispose shared geometry/material; InstancedMesh.dispose() only frees instanceMatrix buffer
        pool.mesh.dispose();
        pool.mesh = null;
      }
      pool.chunks.clear();
      pool.capacity = 0;
    }
    this.pools.clear();
    this.chunkToPoolKeys.clear();
    this.chunkFrustumVisible.clear();
    this.dirtyPools.clear();
  }
}
