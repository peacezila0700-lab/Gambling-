import * as THREE from 'three';
import { getBuildingGlassPbrMaps, getBuildingWallPbrMaps } from './worldTextureAtlas';
import { applyInteriorMappingShader, InteriorMappingController } from './realisticShaders';

/**
 * Cohesive Architectural & World PBR Harmonizer.
 *
 * Fixes the root causes of "plastic / fake 3D" appearance:
 *  - Binds shared photo-blended PBR wall maps (precast seams + rain grime + normal relief)
 *    and curtain-wall glazing maps onto untextured Blender building/landmark GLBs.
 *  - Wires single-pass 3D parallax interior mapping onto skyscraper glass materials.
 *  - Fixes the old unit-box `vStylizedLocalY` bug by computing TRUE world-space Y & instance seed
 *    (after multiplying `instanceMatrix`!) for real 0-3.8m ground-contact AO + damp rain grime
 *    AND subtle per-instance stone/albedo variation so adjacent towers never look stamped.
 *  - Eliminates plastic Fresnel rim glow on architecture & props (keeps subtle rim only on cars/characters).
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

const trackedBuildingInteriorControllers: InteriorMappingController[] = [];

/**
 * Updates global lighting / night-mix uniforms once per frame from the atmosphere clock.
 */
export function updateStylizedGlobalUniforms(nightFactor: number, sunsetFactor = 0): void {
  const n = Math.max(0, Math.min(1, Number.isFinite(nightFactor) ? nightFactor : 0));
  const s = Math.max(0, Math.min(1, Number.isFinite(sunsetFactor) ? sunsetFactor : 0));
  SHARED_STYLIZED_UNIFORMS.uStylizedNightMix.value = n;

  // Warm golden afternoon rim -> amber sunset rim
  const dayR = 0.96 + s * 0.04;
  const dayG = 0.90 - s * 0.24;
  const dayB = 0.84 - s * 0.44;
  SHARED_STYLIZED_UNIFORMS.uStylizedRimColorDay.value.setRGB(dayR, dayG, dayB);

  // Night shifts subtly between cool cyan and warm street neon
  SHARED_STYLIZED_UNIFORMS.uStylizedRimColorNight.value.setRGB(
    0.22 + s * 0.35,
    0.74 - s * 0.18,
    0.98
  );

  for (let i = 0; i < trackedBuildingInteriorControllers.length; i++) {
    trackedBuildingInteriorControllers[i].setNightMix(n);
  }
}

export function getStylizedGlobalNightMix(): number {
  return SHARED_STYLIZED_UNIFORMS.uStylizedNightMix.value;
}

function injectWorldWeatheringAndRimShader(
  mat: THREE.MeshStandardMaterial,
  role: StylizedRole,
  heightSpanM: number
): void {
  const prevCompile = mat.onBeforeCompile;
  const prevKeyFn = mat.customProgramCacheKey?.bind(mat);

  // NO plastic rim glow on architecture, landmarks, props, or interiors!
  const rimStrength =
    role === 'character'
      ? 0.16
      : role === 'vehicle'
      ? 0.10
      : 0.0;
  const isArch = role === 'building' || role === 'landmark';
  const safeHeight = Math.max(2.5, Math.min(6.0, heightSpanM));

  mat.customProgramCacheKey = () =>
    `${prevKeyFn ? prevKeyFn() : 'std'}_world_pbr_v2_${role}_${isArch ? 'arch' : 'std'}`;

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) {
      prevCompile.call(mat, shader, renderer);
    }
    shader.uniforms.uStylizedNightMix = SHARED_STYLIZED_UNIFORMS.uStylizedNightMix;
    shader.uniforms.uStylizedRimColorDay = SHARED_STYLIZED_UNIFORMS.uStylizedRimColorDay;
    shader.uniforms.uStylizedRimColorNight = SHARED_STYLIZED_UNIFORMS.uStylizedRimColorNight;
    shader.uniforms.uStylizedRimStrength = { value: rimStrength };
    shader.uniforms.uStylizedBaseAoH = { value: isArch ? safeHeight : 0.0 };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vStyWorldPos;
varying vec2 vStyInstSeed;
`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vec4 _styWPos = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  _styWPos = instanceMatrix * _styWPos;
  vStyInstSeed = instanceMatrix[3].xz;
#else
  vStyInstSeed = vec2(modelMatrix[3].x, modelMatrix[3].z);
#endif
vStyWorldPos = (modelMatrix * _styWPos).xyz;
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
varying vec3 vStyWorldPos;
varying vec2 vStyInstSeed;

float _styHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
`
      )
      .replace(
        '#include <dithering_fragment>',
        `${
          isArch
            ? `// TRUE world-space ground-contact AO + damp tropical street grime (0..3.8m)
// plus subtle per-instance tone variation so adjacent instanced towers never look identical!
float _instTone = _styHash(vStyInstSeed * 0.13);
float _toneMul = mix(0.90, 1.08, _instTone);
vec3 _warmShift = mix(vec3(0.97, 0.99, 1.02), vec3(1.03, 1.0, 0.95), fract(_instTone * 7.3));
gl_FragColor.rgb *= _toneMul * _warmShift;

float _baseH = max(0.0, vStyWorldPos.y);
float _grimeBand = 1.0 - smoothstep(0.0, uStylizedBaseAoH, _baseH);
float _microNoise = _styHash(floor(vStyWorldPos.xz * 0.65) + vec2(floor(vStyWorldPos.y * 0.45), 0.0));
float _aoFactor = mix(1.0, 0.68 - _microNoise * 0.08, _grimeBand * 0.92);
gl_FragColor.rgb *= _aoFactor;
// Subtle upper sky-dust lift on tall facade corners
float _upperLift = smoothstep(14.0, 48.0, _baseH) * 0.04;
gl_FragColor.rgb += vec3(_upperLift * 0.9, _upperLift * 0.95, _upperLift * 1.1);
`
            : ''
        }${
          rimStrength > 0.01
            ? `vec3 _styN = normalize(normal);
vec3 _styV = normalize(vViewPosition);
float _styFresnel = pow(1.0 - max(dot(_styN, _styV), 0.0), 3.2);
vec3 _styRimCol = mix(uStylizedRimColorDay, uStylizedRimColorNight, uStylizedNightMix);
gl_FragColor.rgb += _styRimCol * _styFresnel * uStylizedRimStrength * (0.55 + 0.45 * max(0.0, _styN.y));
`
            : ''
        }#include <dithering_fragment>
`
      );
  };
  mat.needsUpdate = true;
}

function isArchWallMaterial(nameLower: string): boolean {
  return (
    nameLower.includes('travertine') ||
    nameLower.includes('stucco') ||
    nameLower.includes('concrete') ||
    nameLower.includes('terracotta') ||
    nameLower.includes('sage') ||
    nameLower.includes('ochre') ||
    nameLower.includes('granite') ||
    nameLower.includes('limestone') ||
    nameLower.includes('marble') ||
    nameLower.includes('plaster') ||
    nameLower.includes('stone') ||
    nameLower.includes('brick')
  );
}

function isSoftwareGlTier(): boolean {
  return typeof document !== 'undefined' && document.documentElement?.dataset?.perfTier === 'software_gl';
}

/**
 * Harmonizes all meshes & materials under `root` to ONE cohesive photographic-stylized world look.
 * Idempotent per material (`mat.userData.__stylizedHarmonized`), safe to call on cached templates.
 */
export function harmonizeStylizedObject(
  root: THREE.Object3D,
  opts: StylizedHarmonizeOptions
): number {
  const { role } = opts;
  const heightSpanM = opts.heightSpanM ?? (role === 'landmark' ? 4.5 : 3.8);
  const softGl = isSoftwareGlTier();
  let harmonizedCount = 0;

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    const geom = mesh.geometry as THREE.BufferGeometry | undefined;
    const hasVertexColors = Boolean(geom?.attributes?.color);
    const hasUv = Boolean(geom?.attributes?.uv);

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
      const isLitWindow = matName.includes('litwarm') || matName.includes('litcyan') || matName.includes('glasslit');
      const isGlass =
        !isLitWindow &&
        (matName.includes('glass') || matName.includes('window') || (std.transparent && std.opacity < 0.85));
      const isMetalTrim =
        matName.includes('gold') ||
        matName.includes('chrome') ||
        matName.includes('brass') ||
        matName.includes('bronze') ||
        matName.includes('steel') ||
        std.metalness > 0.65;

      // Bind shared photo-blended PBR maps to untextured Blender architectural GLBs!
      if ((role === 'building' || role === 'landmark') && hasUv && !std.map) {
        if (isGlass) {
          const gMaps = getBuildingGlassPbrMaps();
          if (gMaps) {
            std.map = gMaps.map;
            std.roughnessMap = gMaps.roughnessMap;
            std.color.setHex(0xcbd5e1);
            std.roughness = 0.22;
            std.metalness = 0.42;
            std.envMapIntensity = 1.25;
            std.needsUpdate = true;
          }
        } else if (isArchWallMaterial(matName)) {
          const wMaps = getBuildingWallPbrMaps();
          if (wMaps) {
            std.map = wMaps.map;
            std.roughnessMap = wMaps.roughnessMap;
            if (!softGl) {
              std.normalMap = wMaps.normalMap;
              std.normalScale = new THREE.Vector2(0.55, 0.55);
            }
            std.roughness = 0.92; // multiplied by roughnessMap!
            std.envMapIntensity = 0.65;
            std.needsUpdate = true;
          }
        }
      }

      // Gentle saturation calibration so architectural stucco/stone stays lively under tropical daylight
      if (!isGlass && !isMetalTrim && !isLitWindow && !std.map) {
        const hsl = { h: 0, s: 0, l: 0 };
        std.color.getHSL(hsl);
        if (hsl.s > 0.08 && hsl.s < 0.92) {
          std.color.setHSL(hsl.h, Math.min(0.92, hsl.s + 0.05), hsl.l);
        }
      }

      // Clamp roughness realistically (no greasy plastic buildings!)
      if (!isGlass && !isMetalTrim && !isLitWindow) {
        if (role === 'building' || role === 'landmark' || role === 'interior' || role === 'prop') {
          if (!std.roughnessMap) {
            std.roughness = Math.max(0.55, Math.min(0.84, std.roughness));
          }
          std.envMapIntensity = Math.min(0.75, std.envMapIntensity || 0.68);
        } else if (role === 'foliage') {
          std.roughness = Math.max(0.68, Math.min(0.90, std.roughness));
          std.envMapIntensity = 0.55;
        } else if (role === 'character') {
          std.roughness = Math.max(0.45, Math.min(0.80, std.roughness));
          std.envMapIntensity = 0.85;
        } else if (role === 'vehicle') {
          if (matName.includes('body') || matName.includes('paint')) {
            std.roughness = Math.max(0.14, Math.min(0.28, std.roughness));
            std.metalness = Math.max(0.35, std.metalness);
            std.envMapIntensity = 1.35;
          }
        }
      }

      if (std.userData.__hasCustomWorldShader) continue;

      if (isGlass && (role === 'building' || role === 'landmark') && !std.transparent) {
        // Real single-pass 3D parallax interior rooms on real GPUs; textured curtain glass on software_gl
        if (!softGl) {
          const ctrl = applyInteriorMappingShader(std, {
            bayWidth: 3.6,
            floorHeight: 3.3,
            roomDepth: 3.0,
            emissiveStrength: 1.05,
            tintHex: 0xfde68a,
          });
          trackedBuildingInteriorControllers.push(ctrl);
          std.userData.__hasCustomWorldShader = true;
        }
      } else if (!isGlass && !std.transparent && role !== 'foliage') {
        injectWorldWeatheringAndRimShader(std, role, heightSpanM);
      }
    }
  });

  return harmonizedCount;
}
