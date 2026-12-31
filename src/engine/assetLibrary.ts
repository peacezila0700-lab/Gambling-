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
  | 'prop_barrier'
  | 'prop_sofa'
  | 'prop_coffee_table'
  | 'prop_dining_table'
  | 'prop_bar_stool'
  | 'prop_potted_plant'
  // Phase 1: Blender Semi-Stylized Buildings (13)
  | 'bld_office_glass'
  | 'bld_office_deco'
  | 'bld_hotel_tower'
  | 'bld_condo_highrise'
  | 'bld_shopping_mall'
  | 'bld_shophouse_a'
  | 'bld_shophouse_b'
  | 'bld_convenience'
  | 'bld_restaurant'
  | 'bld_civic_hall'
  | 'bld_tropical_villa'
  | 'bld_warehouse'
  | 'bld_fountain_plaza'
  // Phase 2: Blender Hero Landmarks (10)
  | 'lm_grand_casino'
  | 'lm_supercar_showroom'
  | 'lm_dyno_garage'
  | 'lm_gas_station'
  | 'lm_bank_hq'
  | 'lm_hospital'
  | 'lm_airport_terminal'
  | 'lm_airliner'
  | 'lm_racetrack_grandstand'
  | 'lm_victory_monument'
  // Phase 3: Blender Vehicles (7)
  | 'veh_porsche_gt'
  | 'veh_jdm_coupe'
  | 'veh_pickup_thai'
  | 'veh_superbike'
  | 'veh_scooter_thai'
  | 'veh_tuktuk_bkk'
  | 'veh_taxi_bkk'
  // Phase 4: Blender Foliage & Bangkok Streetscape (7)
  | 'tree_royal_palm'
  | 'tree_rain_tree'
  | 'tree_bougainvillea'
  | 'prop_streetlamp_modern'
  | 'prop_traffic_light'
  | 'prop_thai_street_stall'
  | 'prop_neon_billboard'
  // Phase 5: Blender Interiors (14)
  | 'int_bed_luxury'
  | 'int_kitchen_island'
  | 'int_tv_console'
  | 'int_gaming_desk'
  | 'int_wardrobe'
  | 'int_slot_machine'
  | 'int_roulette_table'
  | 'int_baccarat_table'
  | 'int_chandelier'
  | 'int_car_lift'
  | 'int_tool_cabinet'
  | 'int_reception_bar'
  | 'int_gym_treadmill'
  | 'int_shelf_cooler';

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
  prop_sofa: publicAssetUrl('assets/models/props/sofa_01.glb'),
  prop_coffee_table: publicAssetUrl('assets/models/props/coffee_table.glb'),
  prop_dining_table: publicAssetUrl('assets/models/props/dining_table.glb'),
  prop_bar_stool: publicAssetUrl('assets/models/props/bar_stool.glb'),
  prop_potted_plant: publicAssetUrl('assets/models/props/potted_plant.glb'),
  // Phase 1: Buildings
  bld_office_glass: publicAssetUrl('assets/models/buildings/office_tower_glass.glb'),
  bld_office_deco: publicAssetUrl('assets/models/buildings/office_tower_deco.glb'),
  bld_hotel_tower: publicAssetUrl('assets/models/buildings/hotel_resort_tower.glb'),
  bld_condo_highrise: publicAssetUrl('assets/models/buildings/condo_highrise.glb'),
  bld_shopping_mall: publicAssetUrl('assets/models/buildings/shopping_mall.glb'),
  bld_shophouse_a: publicAssetUrl('assets/models/buildings/bangkok_shophouse_a.glb'),
  bld_shophouse_b: publicAssetUrl('assets/models/buildings/bangkok_shophouse_b.glb'),
  bld_convenience: publicAssetUrl('assets/models/buildings/thai_convenience_store.glb'),
  bld_restaurant: publicAssetUrl('assets/models/buildings/bistro_restaurant.glb'),
  bld_civic_hall: publicAssetUrl('assets/models/buildings/civic_hall.glb'),
  bld_tropical_villa: publicAssetUrl('assets/models/buildings/modern_tropical_villa.glb'),
  bld_warehouse: publicAssetUrl('assets/models/buildings/warehouse_industrial.glb'),
  bld_fountain_plaza: publicAssetUrl('assets/models/buildings/fountain_plaza.glb'),
  // Phase 2: Landmarks
  lm_grand_casino: publicAssetUrl('assets/models/landmarks/lm_grand_casino.glb'),
  lm_supercar_showroom: publicAssetUrl('assets/models/landmarks/lm_supercar_showroom.glb'),
  lm_dyno_garage: publicAssetUrl('assets/models/landmarks/lm_dyno_garage.glb'),
  lm_gas_station: publicAssetUrl('assets/models/landmarks/lm_gas_station.glb'),
  lm_bank_hq: publicAssetUrl('assets/models/landmarks/lm_bank_hq.glb'),
  lm_hospital: publicAssetUrl('assets/models/landmarks/lm_hospital.glb'),
  lm_airport_terminal: publicAssetUrl('assets/models/landmarks/lm_airport_terminal.glb'),
  lm_airliner: publicAssetUrl('assets/models/landmarks/lm_airliner.glb'),
  lm_racetrack_grandstand: publicAssetUrl('assets/models/landmarks/lm_racetrack_grandstand.glb'),
  lm_victory_monument: publicAssetUrl('assets/models/landmarks/lm_victory_monument.glb'),
  // Phase 3: Vehicles
  veh_porsche_gt: publicAssetUrl('assets/models/vehicles/veh_porsche_gt.glb'),
  veh_jdm_coupe: publicAssetUrl('assets/models/vehicles/veh_jdm_coupe.glb'),
  veh_pickup_thai: publicAssetUrl('assets/models/vehicles/veh_pickup_thai.glb'),
  veh_superbike: publicAssetUrl('assets/models/vehicles/veh_superbike.glb'),
  veh_scooter_thai: publicAssetUrl('assets/models/vehicles/veh_scooter_thai.glb'),
  veh_tuktuk_bkk: publicAssetUrl('assets/models/vehicles/veh_tuktuk_bkk.glb'),
  veh_taxi_bkk: publicAssetUrl('assets/models/vehicles/veh_taxi_bkk.glb'),
  // Phase 4: Foliage & Streetscape
  tree_royal_palm: publicAssetUrl('assets/models/props/tree_royal_palm.glb'),
  tree_rain_tree: publicAssetUrl('assets/models/props/tree_rain_tree.glb'),
  tree_bougainvillea: publicAssetUrl('assets/models/props/tree_bougainvillea.glb'),
  prop_streetlamp_modern: publicAssetUrl('assets/models/props/prop_streetlamp_modern.glb'),
  prop_traffic_light: publicAssetUrl('assets/models/props/prop_traffic_light.glb'),
  prop_thai_street_stall: publicAssetUrl('assets/models/props/prop_thai_street_stall.glb'),
  prop_neon_billboard: publicAssetUrl('assets/models/props/prop_neon_billboard.glb'),
  // Phase 5: Interiors
  int_bed_luxury: publicAssetUrl('assets/models/interiors/int_bed_luxury.glb'),
  int_kitchen_island: publicAssetUrl('assets/models/interiors/int_kitchen_island.glb'),
  int_tv_console: publicAssetUrl('assets/models/interiors/int_tv_console.glb'),
  int_gaming_desk: publicAssetUrl('assets/models/interiors/int_gaming_desk.glb'),
  int_wardrobe: publicAssetUrl('assets/models/interiors/int_wardrobe.glb'),
  int_slot_machine: publicAssetUrl('assets/models/interiors/int_slot_machine.glb'),
  int_roulette_table: publicAssetUrl('assets/models/interiors/int_roulette_table.glb'),
  int_baccarat_table: publicAssetUrl('assets/models/interiors/int_baccarat_table.glb'),
  int_chandelier: publicAssetUrl('assets/models/interiors/int_chandelier.glb'),
  int_car_lift: publicAssetUrl('assets/models/interiors/int_car_lift.glb'),
  int_tool_cabinet: publicAssetUrl('assets/models/interiors/int_tool_cabinet.glb'),
  int_reception_bar: publicAssetUrl('assets/models/interiors/int_reception_bar.glb'),
  int_gym_treadmill: publicAssetUrl('assets/models/interiors/int_gym_treadmill.glb'),
  int_shelf_cooler: publicAssetUrl('assets/models/interiors/int_shelf_cooler.glb'),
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
  private inFlightGltfLoads = 0;
  private idleDecoderTimer: ReturnType<typeof setTimeout> | null = null;

  private createDracoLoader(decoderType: 'wasm' | 'js'): DRACOLoader {
    const loader = new ResilientDRACOLoader();
    loader.setDecoderPath(publicAssetUrl('draco/gltf/'));
    if (typeof loader.setWorkerLimit === 'function') {
      const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
      const isMobile = /Android|iPhone|iPad|iPod|Mobile|Tablet|Mi Pad|23043RP34/i.test(ua);
      loader.setWorkerLimit(isMobile ? 2 : 3);
    }
    if (decoderType === 'js') {
      loader.setDecoderConfig({ type: 'js' });
    }
    return loader;
  }

  public cancelIdleDecoderTimer(): void {
    if (this.idleDecoderTimer !== null) {
      clearTimeout(this.idleDecoderTimer);
      this.idleDecoderTimer = null;
    }
  }

  public releaseIdleDecoders(): boolean {
    this.cancelIdleDecoderTimer();
    if (this.inFlightGltfLoads > 0 || !this.dracoLoader) return false;
    try {
      this.dracoLoader.dispose();
    } catch {
      // ignore dispose edge cases
    }
    this.dracoLoader = null;
    if (this.gltfLoader) {
      this.gltfLoader.setDRACOLoader(null as unknown as DRACOLoader);
    }
    return true;
  }

  private scheduleIdleDecoderRelease(): void {
    this.cancelIdleDecoderTimer();
    if (typeof window === 'undefined' || this.inFlightGltfLoads > 0 || !this.dracoLoader) return;
    this.idleDecoderTimer = setTimeout(() => {
      this.idleDecoderTimer = null;
      this.releaseIdleDecoders();
    }, 6000);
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
    }
    this.gltfLoader.setDRACOLoader(this.dracoLoader);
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

    this.cancelIdleDecoderTimer();
    this.ensureLoaders();
    if (!this.gltfLoader) return Promise.resolve(null);

    const url = MODEL_URLS[key];
    this.inFlightGltfLoads += 1;
    const p = (async (): Promise<GLTF | null> => {
      try {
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
      } finally {
        this.inFlightGltfLoads = Math.max(0, this.inFlightGltfLoads - 1);
        if (this.inFlightGltfLoads === 0) {
          this.scheduleIdleDecoderRelease();
        }
      }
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

  public clearHdriCache(): void {
    this.hdriPromises.clear();
  }

  public warmCoreAssets(): void {
    void this.loadGltf('ferrari');
    void this.loadGltf('player_street');
  }

  public getCoreCityWarmList(): ModelKey[] {
    return [
      'bld_office_glass',
      'bld_office_deco',
      'bld_hotel_tower',
      'bld_condo_highrise',
      'bld_shopping_mall',
      'bld_shophouse_a',
      'bld_shophouse_b',
      'bld_convenience',
      'bld_restaurant',
      'bld_civic_hall',
      'bld_tropical_villa',
      'bld_warehouse',
      'bld_fountain_plaza',
      'tree_rain_tree',
      'tree_bougainvillea',
    ];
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

/**
 * Scales a loaded GLB to fit a target bounding footprint (targetW x targetD) and optional
 * targetHeight (or uniform footprint scale), grounded flush at y=0 and centered in X/Z.
 */
export function normalizeGltfToBox(
  obj: THREE.Object3D,
  targetW: number,
  targetD: number,
  targetH?: number
): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.add(obj);
  wrapper.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const sx = targetW / Math.max(0.01, size.x);
  const sz = targetD / Math.max(0.01, size.z);
  const sy =
    targetH && targetH > 0.5
      ? Math.max(Math.min(sx, sz) * 0.65, Math.min(Math.max(sx, sz) * 1.45, targetH / Math.max(0.01, size.y)))
      : (sx + sz) * 0.5;
  obj.scale.set(obj.scale.x * sx, obj.scale.y * sy, obj.scale.z * sz);
  obj.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(obj);
  const center = scaledBox.getCenter(new THREE.Vector3());
  obj.position.x -= center.x;
  obj.position.z -= center.z;
  obj.position.y -= scaledBox.min.y;
  return wrapper;
}

