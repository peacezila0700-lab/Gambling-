import * as THREE from 'three';

/**
 * Unified Semi-Stylized PBR Harmonizer (Fortnite / Overwatch / GTA Stylized).
 *
 * Ensures EVERY 3D asset in the game — newly sculpted Blender 4.0 GLBs (with BVH-baked
 * vertex AO in COLOR_0), existing CC0 vehicles/buildings/characters, and Poly Haven props —
 * shares ONE cohesive art direction:
 *  - Slightly elevated albedo chroma & clean clamped roughness ranges (zero muddy plastic)
 *  - Subtle Hemisphere Rim Light (warm golden-sky by day/sunset, crisp cyan-magenta by night)
 *  - Subtle grounded base darkening on buildings/landmarks so structures sit anchored on sidewalks
 *  - Shared global uniforms updated once per frame with zero extra draw calls
 */

export type StylizedRole =
  | 'building'
  | 'landmark'
  | 'vehicle'
  | 'character'
  | 'prop'
  | 'foliage'
  | 'interior';

export interface StylizedHarmonizeOptions {
  role: StylizedRole;
  nightMix?: number;
  heightSpanM?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

const SHARED_STYLIZED_UNIFORMS = {
  uStylizedNightMix: { value: 0.0 },
  uStylizedRimColorDay: { value: new THREE.Color(0xfff1d6) },
  uStylizedRimColorNight: { value: new THREE.Color(0x38bdf8) },
};

/**
 * Updates global Semi-Stylized rim lighting colors once per frame from the atmosphere clock.
 */
export function updateStylizedGlobalUniforms(nightFactor: number, sunsetFactor = 0): void {
  const n = Math.max(0, Math.min(1, Number.isFinite(nightFactor) ? nightFactor : 0));
  const s = Math.max(0, Math.min(1, Number.isFinite(sunsetFactor) ? sunsetFactor : 0));
  SHARED_STYLIZED_UNIFORMS.uStylizedNightMix.value = n;

  // Blend crisp azure-warm daylight rim -> glowing amber sunset rim
  const dayR = 0.88 + s * 0.12;
  const dayG = 0.94 - s * 0.28;
  const dayB = 1.0 - s * 0.56;
  SHARED_STYLIZED_UNIFORMS.uStylizedRimColorDay.value.setRGB(dayR, dayG, dayB);

  // Night shifts subtly between electric cyan and neon violet
  SHARED_STYLIZED_UNIFORMS.uStylizedRimColorNight.value.setRGB(
    0.22 + s * 0.35,
    0.74 - s * 0.18,
    0.98
  );
}

export function getStylizedGlobalNightMix(): number {
  return SHARED_STYLIZED_UNIFORMS.uStylizedNightMix.value;
}

function boostAlbedoChroma(color: THREE.Color, amount: number): void {
  const hsl = { h: 0, s: 0, l: 0 };
  color.getHSL(hsl);
  if (hsl.s < 0.025) return; // keep pure neutrals neutral
  const nextS = Math.min(0.95, hsl.s * (1 + amount));
  color.setHSL(hsl.h, nextS, hsl.l);
}

function injectStylizedRimShader(
  mat: THREE.MeshStandardMaterial,
  role: StylizedRole,
  heightSpanM: number
): void {
  const prevCompile = mat.onBeforeCompile;
  const prevKeyFn = mat.customProgramCacheKey?.bind(mat);
  const rimStrength =
    role === 'character'
      ? 0.24
      : role === 'vehicle'
      ? 0.18
      : role === 'foliage'
      ? 0.16
      : role === 'landmark'
      ? 0.14
      : role === 'interior'
      ? 0.08
      : 0.12;
  const useBaseAo = role === 'building' || role === 'landmark';
  const safeHeight = Math.max(2.5, Math.min(18, heightSpanM));

  mat.customProgramCacheKey = () =>
    `${prevKeyFn ? prevKeyFn() : 'std'}_semi_stylized_v1_${role}_${useBaseAo ? 'ao' : 'noao'}`;

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) {
      prevCompile.call(mat, shader, renderer);
    }
    shader.uniforms.uStylizedNightMix = SHARED_STYLIZED_UNIFORMS.uStylizedNightMix;
    shader.uniforms.uStylizedRimColorDay = SHARED_STYLIZED_UNIFORMS.uStylizedRimColorDay;
    shader.uniforms.uStylizedRimColorNight = SHARED_STYLIZED_UNIFORMS.uStylizedRimColorNight;
    shader.uniforms.uStylizedRimStrength = { value: rimStrength };
    shader.uniforms.uStylizedBaseAoH = { value: useBaseAo ? safeHeight : 0.0 };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vStylizedLocalY;
`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vStylizedLocalY = position.y;
`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uStylizedNightMix;
uniform vec3 uStylizedRimColorDay;
uniform vec3 uStylizedRimColorNight;
uniform float uStylizedRimStrength;
uniform float uStylizedBaseAoH;
varying float vStylizedLocalY;
`
      )
      .replace(
        '#include <dithering_fragment>',
        `// Subtle stylized Fresnel rim light + grounded base AO
vec3 _styN = normalize(normal);
vec3 _styV = normalize(vViewPosition);
float _styFresnel = pow(1.0 - max(dot(_styN, _styV), 0.0), 3.0);
vec3 _styRimCol = mix(uStylizedRimColorDay, uStylizedRimColorNight, uStylizedNightMix);
gl_FragColor.rgb += _styRimCol * _styFresnel * uStylizedRimStrength * (0.65 + 0.35 * max(0.0, _styN.y));
if (uStylizedBaseAoH > 0.1) {
  float _baseAo = mix(0.76, 1.0, smoothstep(-0.2, uStylizedBaseAoH, vStylizedLocalY));
  gl_FragColor.rgb *= _baseAo;
}
#include <dithering_fragment>
`
      );
  };
  mat.needsUpdate = true;
}

function shouldSkipColorBoost(mat: THREE.MeshStandardMaterial): boolean {
  const n = (mat.name || '').toLowerCase();
  return (
    n.includes('glass') ||
    n.includes('window') ||
    n.includes('emissive') ||
    n.includes('neon') ||
    n.includes('light') ||
    n.includes('mirror') ||
    n.includes('chrome') ||
    n.includes('tire') ||
    n.includes('rubber')
  );
}

/**
 * Harmonizes all meshes & materials under `root` to match the Semi-Stylized art direction.
 * Idempotent per material (`mat.userData.__stylizedHarmonized`), safe to call on cloned/shared caches.
 * Returns the number of materials harmonized in this call.
 */
export function harmonizeStylizedObject(
  root: THREE.Object3D,
  opts: StylizedHarmonizeOptions
): number {
  const { role } = opts;
  const heightSpanM = opts.heightSpanM ?? (role === 'landmark' ? 6.5 : 4.5);
  let harmonizedCount = 0;

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    const geom = mesh.geometry as THREE.BufferGeometry | undefined;
    const hasVertexColors = Boolean(geom?.attributes?.color);

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const isTransparentAny = mats.some((m) => m && m.transparent && m.opacity < 0.9);
    const isEmissiveOnly = mats.some((m) => {
      const nm = (m?.name || '').toLowerCase();
      return nm.includes('neon') || nm.includes('emissive_sign');
    });

    if (opts.castShadow !== undefined) {
      mesh.castShadow = opts.castShadow && !isTransparentAny && !isEmissiveOnly;
    } else if (!isTransparentAny && !isEmissiveOnly) {
      mesh.castShadow = true;
    }
    mesh.receiveShadow = opts.receiveShadow ?? !isEmissiveOnly;

    for (const rawMat of mats) {
      if (!rawMat) continue;
      const std = rawMat as THREE.MeshStandardMaterial;
      if (!('isMeshStandardMaterial' in std) || !std.isMeshStandardMaterial) continue;

      if (hasVertexColors && !std.vertexColors) {
        std.vertexColors = true;
        std.needsUpdate = true;
      }

      if (std.userData.__stylizedHarmonized) continue;
      std.userData.__stylizedHarmonized = true;
      harmonizedCount += 1;

      const matName = (std.name || '').toLowerCase();
      const isGlass =
        matName.includes('glass') || matName.includes('window') || (std.transparent && std.opacity < 0.85);
      const isMetalTrim =
        matName.includes('gold') ||
        matName.includes('chrome') ||
        matName.includes('brass') ||
        matName.includes('steel') ||
        std.metalness > 0.65;

      if (!shouldSkipColorBoost(std)) {
        const chromaBoost =
          role === 'foliage' ? 0.16 : role === 'vehicle' ? 0.1 : role === 'character' ? 0.12 : 0.1;
        boostAlbedoChroma(std.color, chromaBoost);
      }

      // Clamp roughness into crisp Semi-Stylized ranges (avoid muddy matte & greasy plastic)
      if (!isGlass && !isMetalTrim) {
        if (role === 'building' || role === 'landmark' || role === 'interior' || role === 'prop') {
          std.roughness = Math.max(0.32, Math.min(0.84, std.roughness));
          std.envMapIntensity = Math.max(0.9, std.envMapIntensity || 1.0);
        } else if (role === 'foliage') {
          std.roughness = Math.max(0.62, Math.min(0.86, std.roughness));
          std.envMapIntensity = 0.85;
        } else if (role === 'character') {
          std.roughness = Math.max(0.42, Math.min(0.78, std.roughness));
          std.envMapIntensity = 1.05;
        } else if (role === 'vehicle') {
          if (matName.includes('body') || matName.includes('paint')) {
            std.roughness = Math.max(0.14, Math.min(0.32, std.roughness));
            std.metalness = Math.max(0.35, std.metalness);
            std.envMapIntensity = 1.35;
          }
        }
      }

      // Skip custom onBeforeCompile on materials that already have a bespoke shader hook
      if (std.userData.__hasCustomWorldShader) continue;
      if (!isGlass && !std.transparent) {
        injectStylizedRimShader(std, role, heightSpanM);
      }
    }
  });

  return harmonizedCount;
}
