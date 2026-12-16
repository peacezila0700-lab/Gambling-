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
  | 'barn_lamp';

export type HdriKey = 'day' | 'sunset' | 'night';

export interface PbrMapSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

const MODEL_URLS: Record<ModelKey, string> = {
  ferrari: '/assets/models/ferrari.glb',
  car_concept: '/assets/models/car_concept.glb',
  soldier: '/assets/models/soldier.glb',
  michelle: '/assets/models/michelle.glb',
  sheen_chair: '/assets/models/sheen_chair.glb',
  boombox: '/assets/models/boombox.glb',
  barn_lamp: '/assets/models/barn_lamp.glb',
};

const HDRI_URLS: Record<HdriKey, string> = {
  day: '/assets/hdri/day.hdr',
  sunset: '/assets/hdri/sunset.hdr',
  night: '/assets/hdri/night.hdr',
};

class SharedAssetLibrary {
  private dracoLoader: DRACOLoader | null = null;
  private gltfLoader: GLTFLoader | null = null;
  private hdrLoader: HDRLoader | null = null;
  private texLoader: THREE.TextureLoader | null = null;

  private gltfPromises = new Map<ModelKey, Promise<GLTF | null>>();
  private gltfCache = new Map<ModelKey, GLTF>();
  private texPromises = new Map<string, Promise<THREE.Texture | null>>();
  private hdriPromises = new Map<HdriKey, Promise<THREE.Texture | null>>();

  private ensureLoaders() {
    if (typeof window === 'undefined') return;
    if (!this.dracoLoader) {
      this.dracoLoader = new DRACOLoader();
      this.dracoLoader.setDecoderPath('/draco/gltf/');
      this.dracoLoader.preload();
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

  public loadGltf(key: ModelKey): Promise<GLTF | null> {
    if (this.gltfCache.has(key)) return Promise.resolve(this.gltfCache.get(key)!);
    if (this.gltfPromises.has(key)) return this.gltfPromises.get(key)!;

    this.ensureLoaders();
    if (!this.gltfLoader) return Promise.resolve(null);

    const p = new Promise<GLTF | null>((resolve) => {
      this.gltfLoader!.load(
        MODEL_URLS[key],
        (gltf) => {
          this.gltfCache.set(key, gltf);
          resolve(gltf);
        },
        undefined,
        (err) => {
          console.warn(`[AssetLibrary] Failed loading ${key}:`, err);
          resolve(null);
        }
      );
    });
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
      this.loadTexture(`/assets/textures/${prefix}_diff.jpg`, {
        colorSpace: THREE.SRGBColorSpace,
        repeatX,
        repeatY,
        anisotropy,
      }),
      this.loadTexture(`/assets/textures/${prefix}_nor.jpg`, {
        colorSpace: THREE.NoColorSpace,
        repeatX,
        repeatY,
        anisotropy,
      }),
      this.loadTexture(`/assets/textures/${prefix}_rough.jpg`, {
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
    void this.loadGltf('michelle');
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
