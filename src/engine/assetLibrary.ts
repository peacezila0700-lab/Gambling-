import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

export type ModelKey =
  | 'ferrari'
  | 'car_concept'
  | 'soldier'
  | 'michelle'
  | 'sheen_chair'
  | 'boombox'
  | 'barn_lamp'
  | 'police_car'
  | 'sedan_silver'
  | 'suv_black'
  | 'modern_house'
  | 'modern_duplex'
  | 'asian_shophouse'
  | 'player_street'
  | 'player_gangster'
  | 'player_ceo'
  | 'player_rider'
  | 'npc_woman_exec'
  | 'npc_police'
  | 'npc_civilian'
  | 'prop_hydrant'
  | 'prop_trash_can'
  | 'prop_bench'
  | 'prop_barrier';

export type HdriKey = 'day' | 'sunset' | 'night';

export interface PbrMapSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

export function publicAssetUrl(path: string): string {
  const rawBase =
    typeof import.meta !== 'undefined' && (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL
      ? (import.meta as { env?: { BASE_URL?: string } }).env!.BASE_URL!
      : '/';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const cleanPath = path.replace(/^\/+/, '');
  return `${base}${cleanPath}`;
}

const MODEL_URLS: Record<ModelKey, string> = {
  ferrari: publicAssetUrl('assets/models/ferrari.glb'),
  car_concept: publicAssetUrl('assets/models/car_concept.glb'),
  soldier: publicAssetUrl('assets/models/soldier.glb'),
  michelle: publicAssetUrl('assets/models/michelle.glb'),
  sheen_chair: publicAssetUrl('assets/models/sheen_chair.glb'),
  boombox: publicAssetUrl('assets/models/boombox.glb'),
  barn_lamp: publicAssetUrl('assets/models/barn_lamp.glb'),
  police_car: publicAssetUrl('assets/models/police_car.glb'),
  sedan_silver: publicAssetUrl('assets/models/sedan_silver.glb'),
  suv_black: publicAssetUrl('assets/models/suv_black.glb'),
  modern_house: publicAssetUrl('assets/models/modern_house.glb'),
  modern_duplex: publicAssetUrl('assets/models/modern_duplex.glb'),
  asian_shophouse: publicAssetUrl('assets/models/asian_shophouse.glb'),
  player_street: publicAssetUrl('assets/models/characters/player_street.glb'),
  player_gangster: publicAssetUrl('assets/models/characters/player_gangster.glb'),
  player_ceo: publicAssetUrl('assets/models/characters/player_ceo.glb'),
  player_rider: publicAssetUrl('assets/models/characters/player_rider.glb'),
  npc_woman_exec: publicAssetUrl('assets/models/characters/npc_woman_exec.glb'),
  npc_police: publicAssetUrl('assets/models/characters/npc_police.glb'),
  npc_civilian: publicAssetUrl('assets/models/characters/npc_civilian.glb'),
  prop_hydrant: publicAssetUrl('assets/models/props/fire_hydrant.glb'),
  prop_trash_can: publicAssetUrl('assets/models/props/metal_trash_can.glb'),
  prop_bench: publicAssetUrl('assets/models/props/painted_wooden_bench.glb'),
  prop_barrier: publicAssetUrl('assets/models/props/concrete_road_barrier.glb'),
};

const HDRI_URLS: Record<HdriKey, string> = {
  day: publicAssetUrl('assets/hdri/day.hdr'),
  sunset: publicAssetUrl('assets/hdri/sunset.hdr'),
  night: publicAssetUrl('assets/hdri/night.hdr'),
};

/**
 * Resilient DRACOLoader wrapper:
 * 1) Retries transient 502/network hiccups when fetching draco_decoder.wasm/js
 *    (e.g. during dev-server cold starts or proxy restarts).
 * 2) Guards preload() (which GLTFLoader calls internally) so a failed preload
 *    never escapes as an unhandled promise rejection.
 */
class ResilientDRACOLoader extends DRACOLoader {
  public override preload(): this {
    const internal = this as unknown as {
      _initDecoder?: () => Promise<unknown> | null;
      decoderPending?: Promise<unknown> | null;
    };
    const pending = typeof internal._initDecoder === 'function' ? internal._initDecoder() : null;
    if (pending && typeof pending.catch === 'function') {
      pending.catch(() => {
        if (internal.decoderPending === pending) {
          internal.decoderPending = null;
        }
      });
    }
    return this;
  }

  public _loadLibrary(url: string, responseType: string): Promise<string | ArrayBuffer> {
    const baseProto = DRACOLoader.prototype as unknown as {
      _loadLibrary: (u: string, rt: string) => Promise<string | ArrayBuffer>;
    };
    const delays = [0, 450, 1000, 1800];
    return (async () => {
      let lastErr: unknown = null;
      for (let i = 0; i < delays.length; i++) {
        if (delays[i] > 0) {
          await new Promise((r) => setTimeout(r, delays[i]));
        }
        try {
          return await baseProto._loadLibrary.call(this, url, responseType);
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr;
    })();
  }
}

class SharedAssetLibrary {
  private dracoLoader: DRACOLoader | null = null;
  private gltfLoader: GLTFLoader | null = null;
  private hdrLoader: HDRLoader | null = null;
  private texLoader: THREE.TextureLoader | null = null;

  private gltfPromises = new Map<ModelKey, Promise<GLTF | null>>();
  private gltfCache = new Map<ModelKey, GLTF>();
  private texPromises = new Map<string, Promise<THREE.Texture | null>>();
  private hdriPromises = new Map<HdriKey, Promise<THREE.Texture | null>>();

  private createDracoLoader(decoderType: 'wasm' | 'js'): DRACOLoader {
    const loader = new ResilientDRACOLoader();
    loader.setDecoderPath(publicAssetUrl('draco/gltf/'));
    if (decoderType === 'js') {
      loader.setDecoderConfig({ type: 'js' });
    }
    return loader;
  }

  private resetDracoLoader(decoderType: 'wasm' | 'js') {
    if (this.dracoLoader) {
      this.dracoLoader.dispose();
    }
    this.dracoLoader = this.createDracoLoader(decoderType);
    if (this.gltfLoader) {
      this.gltfLoader.setDRACOLoader(this.dracoLoader);
    }
  }

  private ensureLoaders() {
    if (typeof window === 'undefined') return;
    if (!this.dracoLoader) {
      this.dracoLoader = this.createDracoLoader('wasm');
    }
    if (!this.gltfLoader) {
      this.gltfLoader = new GLTFLoader();
      this.gltfLoader.setDRACOLoader(this.dracoLoader);
    }
    if (!this.hdrLoader) {
      this.hdrLoader = new HDRLoader();
    }
    if (!this.texLoader) {
      this.texLoader = new THREE.TextureLoader();
    }
  }

  private loadGltfOnce(url: string): Promise<GLTF> {
    return new Promise<GLTF>((resolve, reject) => {
      if (!this.gltfLoader) {
        reject(new Error('GLTFLoader unavailable'));
        return;
      }
      this.gltfLoader.load(url, resolve, undefined, reject);
    });
  }

  public loadGltf(key: ModelKey): Promise<GLTF | null> {
    if (this.gltfCache.has(key)) return Promise.resolve(this.gltfCache.get(key)!);
    if (this.gltfPromises.has(key)) return this.gltfPromises.get(key)!;

    this.ensureLoaders();
    if (!this.gltfLoader) return Promise.resolve(null);

    const url = MODEL_URLS[key];
    const p = (async (): Promise<GLTF | null> => {
      const retryDelaysMs = [0, 600, 1400];
      for (let attempt = 0; attempt < retryDelaysMs.length; attempt++) {
        if (retryDelaysMs[attempt] > 0) {
          await new Promise((r) => setTimeout(r, retryDelaysMs[attempt]));
        }
        try {
          const gltf = await this.loadGltfOnce(url);
          this.gltfCache.set(key, gltf);
          return gltf;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const isDracoErr = msg.toLowerCase().includes('draco') || msg.toLowerCase().includes('wasm');
          if (attempt < retryDelaysMs.length - 1) {
            if (isDracoErr) {
              // Reset poisoned decoderPending; fall back to JS decoder on final retry if WASM still fails
              this.resetDracoLoader(attempt === 0 ? 'wasm' : 'js');
            }
            continue;
          }
          console.warn(`[AssetLibrary] Failed loading ${key} after ${retryDelaysMs.length} attempts:`, err);
        }
      }
      this.gltfPromises.delete(key);
      return null;
    })();

    this.gltfPromises.set(key, p);
    return p;
  }

  public async cloneModel(key: ModelKey, skinned = false): Promise<{
    root: THREE.Object3D;
    animations: THREE.AnimationClip[];
  } | null> {
    const gltf = await this.loadGltf(key);
    if (!gltf) return null;
    const root = skinned ? cloneSkinned(gltf.scene) : gltf.scene.clone(true);
    return { root, animations: gltf.animations || [] };
  }

  public loadTexture(
    url: string,
    opts?: {
      colorSpace?: THREE.ColorSpace;
      repeatX?: number;
      repeatY?: number;
      anisotropy?: number;
      wrap?: THREE.Wrapping;
    }
  ): Promise<THREE.Texture | null> {
    const cacheKey = `${url}|${opts?.colorSpace ?? 'none'}|${opts?.repeatX ?? 1}x${opts?.repeatY ?? 1}`;
    if (this.texPromises.has(cacheKey)) return this.texPromises.get(cacheKey)!;

    this.ensureLoaders();
    if (!this.texLoader) return Promise.resolve(null);

    const p = new Promise<THREE.Texture | null>((resolve) => {
      this.texLoader!.load(
        url,
        (tex) => {
          tex.colorSpace = opts?.colorSpace ?? THREE.NoColorSpace;
          tex.wrapS = opts?.wrap ?? THREE.RepeatWrapping;
          tex.wrapT = opts?.wrap ?? THREE.RepeatWrapping;
          if (opts?.repeatX || opts?.repeatY) {
            tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
          }
          if (opts?.anisotropy) {
            tex.anisotropy = opts.anisotropy;
          }
          tex.needsUpdate = true;
          resolve(tex);
        },
        undefined,
        () => resolve(null)
      );
    });
    this.texPromises.set(cacheKey, p);
    return p;
  }

  public async loadPbrMaps(
    prefix: 'asphalt' | 'sidewalk' | 'concrete' | 'wood',
    repeatX: number,
    repeatY: number,
    anisotropy: number
  ): Promise<PbrMapSet | null> {
    const [map, normalMap, roughnessMap] = await Promise.all([
      this.loadTexture(publicAssetUrl(`assets/textures/${prefix}_diff.jpg`), {
        colorSpace: THREE.SRGBColorSpace,
        repeatX,
        repeatY,
        anisotropy,
      }),
      this.loadTexture(publicAssetUrl(`assets/textures/${prefix}_nor.jpg`), {
        colorSpace: THREE.NoColorSpace,
        repeatX,
        repeatY,
        anisotropy,
      }),
      this.loadTexture(publicAssetUrl(`assets/textures/${prefix}_rough.jpg`), {
        colorSpace: THREE.NoColorSpace,
        repeatX,
        repeatY,
        anisotropy,
      }),
    ]);
    if (!map || !normalMap || !roughnessMap) return null;
    return { map, normalMap, roughnessMap };
  }

  public loadHdriEnv(
    key: HdriKey,
    pmrem: THREE.PMREMGenerator
  ): Promise<THREE.Texture | null> {
    if (this.hdriPromises.has(key)) return this.hdriPromises.get(key)!;
    this.ensureLoaders();
    if (!this.hdrLoader) return Promise.resolve(null);

    const p = new Promise<THREE.Texture | null>((resolve) => {
      this.hdrLoader!.load(
        HDRI_URLS[key],
        (hdrTex) => {
          hdrTex.mapping = THREE.EquirectangularReflectionMapping;
          const rt = pmrem.fromEquirectangular(hdrTex);
          hdrTex.dispose();
          resolve(rt.texture);
        },
        undefined,
        (err) => {
          console.warn(`[AssetLibrary] Failed loading HDRI ${key}:`, err);
          resolve(null);
        }
      );
    });
    this.hdriPromises.set(key, p);
    return p;
  }

  public warmCoreAssets(): void {
    void this.loadGltf('ferrari');
    void this.loadGltf('player_street');
  }
}

export const assetLibrary = new SharedAssetLibrary();

/**
 * Helper to normalize any loaded GLB so its base sits at y=0, centered in X/Z,
 * and scaled cleanly to a target metric dimension.
 */
export function normalizeGltfRoot(
  obj: THREE.Object3D,
  targetDim: number,
  axis: 'length' | 'height' | 'max' = 'max'
): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.add(obj);
  wrapper.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const curDim =
    axis === 'height'
      ? Math.max(0.001, size.y)
      : axis === 'length'
      ? Math.max(0.001, Math.max(size.x, size.z))
      : Math.max(0.001, Math.max(size.x, size.y, size.z));
  const scale = targetDim / curDim;
  obj.scale.multiplyScalar(scale);
  obj.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(obj);
  const center = scaledBox.getCenter(new THREE.Vector3());
  obj.position.x -= center.x;
  obj.position.z -= center.z;
  obj.position.y -= scaledBox.min.y;
  return wrapper;
}
