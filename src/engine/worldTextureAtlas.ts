import * as THREE from 'three';

/**
 * Shared lazy-cached world PBR & alpha-foliage texture atlas.
 * Loaded ONCE per session and shared across all GPU-instanced buildings, landmarks,
 * alpha-card trees, curbs, and ground contact shadow decals (tiny VRAM footprint on Adreno 650!).
 */

export interface WallPbrMaps {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

export interface GlassPbrMaps {
  map: THREE.Texture;
  roughnessMap: THREE.Texture;
}

export interface BarkPbrMaps {
  map: THREE.Texture;
  normalMap: THREE.Texture;
}

let texLoader: THREE.TextureLoader | null = null;
let cachedWallMaps: WallPbrMaps | null = null;
let cachedGlassMaps: GlassPbrMaps | null = null;
let cachedBarkMaps: BarkPbrMaps | null = null;
let cachedCurbMap: THREE.Texture | null = null;
let cachedShadowBlob: THREE.Texture | null = null;
const cachedLeafMaps = new Map<'rain_tree' | 'bougainvillea' | 'palm', THREE.Texture>();

function getLoader(): THREE.TextureLoader | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  if (!texLoader) {
    texLoader = new THREE.TextureLoader();
  }
  return texLoader;
}

function loadTex(
  relPath: string,
  opts: { srgb?: boolean; repeat?: boolean; aniso?: number; clamp?: boolean } = {}
): THREE.Texture | null {
  const loader = getLoader();
  if (!loader) return null;
  const tex = loader.load(`./assets/textures/world/${relPath}`);
  if (opts.srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  if (opts.clamp) {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  } else if (opts.repeat !== false) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.anisotropy = opts.aniso ?? 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

export function getBuildingWallPbrMaps(): WallPbrMaps | null {
  if (typeof window === 'undefined') return null;
  if (cachedWallMaps) return cachedWallMaps;
  const map = loadTex('bkk_concrete_wall_diff.jpg', { srgb: true, repeat: true, aniso: 4 });
  const normalMap = loadTex('bkk_concrete_wall_nor.jpg', { srgb: false, repeat: true, aniso: 4 });
  const roughnessMap = loadTex('bkk_concrete_wall_rough.jpg', { srgb: false, repeat: true, aniso: 2 });
  if (!map || !normalMap || !roughnessMap) return null;
  cachedWallMaps = { map, normalMap, roughnessMap };
  return cachedWallMaps;
}

export function getBuildingGlassPbrMaps(): GlassPbrMaps | null {
  if (typeof window === 'undefined') return null;
  if (cachedGlassMaps) return cachedGlassMaps;
  const map = loadTex('bkk_glass_curtain_diff.jpg', { srgb: true, repeat: true, aniso: 4 });
  const roughnessMap = loadTex('bkk_glass_curtain_rough.jpg', { srgb: false, repeat: true, aniso: 2 });
  if (!map || !roughnessMap) return null;
  cachedGlassMaps = { map, roughnessMap };
  return cachedGlassMaps;
}

export function getTreeBarkMaps(): BarkPbrMaps | null {
  if (typeof window === 'undefined') return null;
  if (cachedBarkMaps) return cachedBarkMaps;
  const map = loadTex('tree_bark_diff.jpg', { srgb: true, repeat: true, aniso: 4 });
  const normalMap = loadTex('tree_bark_nor.jpg', { srgb: false, repeat: true, aniso: 4 });
  if (!map || !normalMap) return null;
  cachedBarkMaps = { map, normalMap };
  return cachedBarkMaps;
}

export function getLeafCardTexture(kind: 'rain_tree' | 'bougainvillea' | 'palm'): THREE.Texture | null {
  if (typeof window === 'undefined') return null;
  const existing = cachedLeafMaps.get(kind);
  if (existing) return existing;
  const file =
    kind === 'rain_tree'
      ? 'foliage_rain_tree.png'
      : kind === 'bougainvillea'
      ? 'foliage_bougainvillea.png'
      : 'foliage_palm_frond.png';
  const tex = loadTex(file, { srgb: true, clamp: true, aniso: 4 });
  if (!tex) return null;
  cachedLeafMaps.set(kind, tex);
  return tex;
}

export function getContactShadowTexture(): THREE.Texture | null {
  if (typeof window === 'undefined') return null;
  if (cachedShadowBlob) return cachedShadowBlob;
  const tex = loadTex('contact_shadow_blob.png', { srgb: true, clamp: true, aniso: 2 });
  if (!tex) return null;
  cachedShadowBlob = tex;
  return cachedShadowBlob;
}

export function getWeatheredCurbTexture(): THREE.Texture | null {
  if (typeof window === 'undefined') return null;
  if (cachedCurbMap) return cachedCurbMap;
  const tex = loadTex('curb_redwhite_weathered.jpg', { srgb: true, repeat: true, aniso: 4 });
  if (!tex) return null;
  cachedCurbMap = tex;
  return cachedCurbMap;
}
