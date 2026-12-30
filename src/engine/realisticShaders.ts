import * as THREE from 'three';

export interface InteriorMappingController {
  setNightMix: (nightMix: number) => void;
}

export interface WetAsphaltController {
  setWetness: (wetness: number, timeSec: number, nightMix?: number) => void;
}

export interface InteriorMappingOptions {
  bayWidth?: number;
  floorHeight?: number;
  roomDepth?: number;
  emissiveStrength?: number;
  tintHex?: number;
}

/**
 * Generates a soft radially feathered conical beam texture so headlight ground illumination pools
 * blend smoothly onto asphalt without hard rectangular plane borders.
 */
export function createSoftHeadlightBeamTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 256, 256);
  // Draw elongated soft Gaussian pool that fades completely to alpha=0 before all 4 borders
  ctx.save();
  ctx.translate(128, 178);
  ctx.scale(0.82, 1.32);
  const coneGrad = ctx.createRadialGradient(0, 28, 6, 0, -24, 118);
  coneGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.72)');
  coneGrad.addColorStop(0.24, 'rgba(240, 249, 255, 0.36)');
  coneGrad.addColorStop(0.55, 'rgba(224, 242, 254, 0.11)');
  coneGrad.addColorStop(0.82, 'rgba(224, 242, 254, 0.025)');
  coneGrad.addColorStop(1.0, 'rgba(224, 242, 254, 0.0)');
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.arc(0, -24, 118, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Horizontal edge feather pass so zero rectangular seam can ever appear
  ctx.globalCompositeOperation = 'destination-in';
  const sideFade = ctx.createLinearGradient(0, 0, 256, 0);
  sideFade.addColorStop(0.0, 'rgba(255,255,255,0)');
  sideFade.addColorStop(0.2, 'rgba(255,255,255,1)');
  sideFade.addColorStop(0.8, 'rgba(255,255,255,1)');
  sideFade.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = sideFade;
  ctx.fillRect(0, 0, 256, 256);

  const vertFade = ctx.createLinearGradient(0, 0, 0, 256);
  vertFade.addColorStop(0.0, 'rgba(255,255,255,0)');
  vertFade.addColorStop(0.22, 'rgba(255,255,255,1)');
  vertFade.addColorStop(0.85, 'rgba(255,255,255,1)');
  vertFade.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = vertFade;
  ctx.fillRect(0, 0, 256, 256);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft radially feathered oval ground-glow alpha texture for neon underglow
 * so vehicle underglow blends naturally onto asphalt with zero square rectangle borders.
 */
export function createSoftUnderglowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 256, 256);
  ctx.save();
  ctx.translate(128, 128);
  ctx.scale(0.86, 1.0);
  const grad = ctx.createRadialGradient(0, 0, 12, 0, 0, 124);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.38, 'rgba(255, 255, 255, 0.62)');
  grad.addColorStop(0.72, 'rgba(255, 255, 255, 0.18)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 124, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Extends a MeshStandardMaterial / MeshPhysicalMaterial (including InstancedMesh skyscrapers & condos)
 * with single-draw-call world-space 3D parallax interior mapping behind recessed curtain-wall mullions.
 */
export function applyInteriorMappingShader(
  mat: THREE.MeshStandardMaterial,
  opts: InteriorMappingOptions = {}
): InteriorMappingController {
  const bayWidth = opts.bayWidth ?? 4.2;
  const floorHeight = opts.floorHeight ?? 3.6;
  const roomDepth = opts.roomDepth ?? 3.4;
  const emissiveStrength = opts.emissiveStrength ?? 1.25;
  const tintColor = new THREE.Color(opts.tintHex ?? 0xfef3c7);

  const uniforms = {
    uNightMix: { value: 0.35 },
    uRoomScale: { value: new THREE.Vector3(bayWidth, floorHeight, roomDepth) },
    uInteriorEmissive: { value: emissiveStrength },
    uInteriorTint: { value: tintColor },
  };

  const prevCompile = mat.onBeforeCompile;
  const prevCacheKey = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () =>
    `${prevCacheKey ? prevCacheKey() : 'std'}_interior_map_v1_${bayWidth}_${floorHeight}`;

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) {
      prevCompile.call(mat, shader, renderer);
    }
    shader.uniforms.uNightMix = uniforms.uNightMix;
    shader.uniforms.uRoomScale = uniforms.uRoomScale;
    shader.uniforms.uInteriorEmissive = uniforms.uInteriorEmissive;
    shader.uniforms.uInteriorTint = uniforms.uInteriorTint;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vIntWorldPos;
varying vec3 vIntWorldNormal;
varying vec3 vIntInstSeed;
`
      )
      .replace(
        '#include <defaultnormal_vertex>',
        `vec3 _intObjNormal = objectNormal;
vec3 _intSeed = vec3(0.0);
#ifdef USE_INSTANCING
  mat3 _intInstMat3 = mat3(instanceMatrix);
  _intObjNormal = _intInstMat3 * _intObjNormal;
  _intSeed = instanceMatrix[3].xyz;
#endif
vIntWorldNormal = normalize(mat3(modelMatrix) * _intObjNormal);
vIntInstSeed = _intSeed;
#include <defaultnormal_vertex>
`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vec4 _intWPos = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  _intWPos = instanceMatrix * _intWPos;
#endif
vIntWorldPos = (modelMatrix * _intWPos).xyz;
`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uNightMix;
uniform vec3 uRoomScale;
uniform float uInteriorEmissive;
uniform vec3 uInteriorTint;
varying vec3 vIntWorldPos;
varying vec3 vIntWorldNormal;
varying vec3 vIntInstSeed;

float intHash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
vec3 _wn = normalize(vIntWorldNormal);
float _isFacade = 1.0 - smoothstep(0.35, 0.72, abs(_wn.y));
vec3 _interiorRgb = vec3(0.0);
float _roomLit = 0.0;
float _glassWindowMask = 0.0;
if (_isFacade > 0.01) {
  float _useZFace = step(abs(_wn.x), abs(_wn.z));
  float _uCoord = mix(vIntWorldPos.z, vIntWorldPos.x, _useZFace);
  vec2 _cellUv = vec2(_uCoord / uRoomScale.x, vIntWorldPos.y / uRoomScale.y);
  vec2 _cellId = floor(_cellUv);
  vec2 _fUv = fract(_cellUv);

  // Dark metallic mullion & floor-slab frame separating individual glass bays
  float _mx = min(_fUv.x, 1.0 - _fUv.x);
  float _my = min(_fUv.y, 1.0 - _fUv.y);
  _glassWindowMask = smoothstep(0.055, 0.095, _mx) * smoothstep(0.11, 0.16, _my);

  // Build world->room ray for genuine 3D parallax interior depth
  vec3 _viewWorld = normalize(vIntWorldPos - cameraPosition);
  vec3 _tangentU = _useZFace > 0.5 ? vec3(sign(_wn.z) * 1.0, 0.0, 0.0) : vec3(0.0, 0.0, -sign(_wn.x));
  vec3 _tangentV = vec3(0.0, 1.0, 0.0);
  vec3 _rayRoom = vec3(
    dot(_viewWorld, _tangentU) / max(0.25, uRoomScale.x),
    dot(_viewWorld, _tangentV) / max(0.25, uRoomScale.y),
    -dot(_viewWorld, _wn) / max(0.25, uRoomScale.z)
  );
  vec3 _rayDir = normalize(vec3(_rayRoom.xy, max(0.18, _rayRoom.z)));

  // Intersect unit room box [0..1, 0..1, 0..1]
  vec3 _entry = vec3(_fUv.x, _fUv.y, 0.0);
  float _tx = _rayDir.x > 0.0 ? (1.0 - _entry.x) / max(0.0001, _rayDir.x) : -_entry.x / min(-0.0001, _rayDir.x);
  float _ty = _rayDir.y > 0.0 ? (1.0 - _entry.y) / max(0.0001, _rayDir.y) : -_entry.y / min(-0.0001, _rayDir.y);
  float _tz = 1.0 / max(0.0001, _rayDir.z);
  float _tHit = min(min(_tx, _ty), _tz);
  vec3 _hitPos = clamp(_entry + _rayDir * _tHit, 0.0, 1.0);

  // Room seed determines warm/cool occupancy, blinds, and furniture strip
  float _seedVal = intHash21(_cellId + vIntInstSeed.xz * 0.17 + vec2(_useZFace * 13.7, 3.1));
  float _hueChoice = intHash21(_cellId * 1.93 + vIntInstSeed.zx * 0.11);
  float _litThreshold = mix(0.84, 0.34, uNightMix);
  _roomLit = step(_litThreshold, _seedVal);

  // Subtle shading per interior wall / ceiling / floor + dark lower desk/sofa band
  float _isCeiling = smoothstep(0.92, 0.99, _hitPos.y);
  float _isFloor = 1.0 - smoothstep(0.02, 0.1, _hitPos.y);
  float _furnitureBand = smoothstep(0.26, 0.14, _hitPos.y) * step(0.32, _hitPos.z);
  float _depthShade = mix(0.85, 0.32, _hitPos.z);

  vec3 _warmRoom = uInteriorTint * vec3(1.0, 0.88, 0.68);
  vec3 _coolRoom = vec3(0.68, 0.88, 1.0);
  vec3 _neonAccent = _hueChoice > 0.86 ? vec3(0.35, 0.9, 1.0) : vec3(1.0, 0.48, 0.72);
  vec3 _baseRoomTone = _hueChoice < 0.52 ? _warmRoom : (_hueChoice < 0.84 ? _coolRoom : _neonAccent);

  // Ceiling LED troffer light & backwall contrast
  vec3 _litRoomColor = _baseRoomTone * (_depthShade * mix(0.95, 0.38, _furnitureBand));
  _litRoomColor += _baseRoomTone * _isCeiling * 0.55;
  _litRoomColor *= (1.0 - _isFloor * 0.45);

  // Subtle horizontal venetian blinds near upper glass third
  float _blinds = step(0.76, _fUv.y) * smoothstep(0.35, 0.75, sin(_fUv.y * 95.0) * 0.5 + 0.5) * step(0.45, _hueChoice);
  vec3 _darkRoomColor = vec3(0.04, 0.07, 0.13) * _depthShade;
  _interiorRgb = mix(_darkRoomColor, _litRoomColor, _roomLit);
  _interiorRgb = mix(_interiorRgb, vec3(0.18, 0.22, 0.28), _blinds * 0.55);

  // Blend metallic mullion frame vs sleek reflective architectural glass with subtle room depth
  vec3 _mullionColor = vec3(0.06, 0.08, 0.12);
  float _interiorMix = mix(0.28, 0.72, uNightMix);
  vec3 _tintedGlassBase = mix(diffuseColor.rgb * 0.52, vec3(0.11, 0.21, 0.34), 0.45);
  vec3 _facadeComposite = mix(_mullionColor, mix(_tintedGlassBase, _interiorRgb, _interiorMix), _glassWindowMask);
  diffuseColor.rgb = mix(diffuseColor.rgb, _facadeComposite, _isFacade);
}
`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
if (_isFacade > 0.01) {
  roughnessFactor = mix(roughnessFactor, mix(0.42, 0.06, _glassWindowMask), _isFacade);
}
`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
if (_isFacade > 0.01) {
  float _nightGlowGain = mix(0.06, 1.0, uNightMix) * uInteriorEmissive;
  totalEmissiveRadiance += _interiorRgb * (_glassWindowMask * _roomLit * _isFacade * _nightGlowGain);
}
`
      );
  };

  return {
    setNightMix: (nightMix: number) => {
      uniforms.uNightMix.value = THREE.MathUtils.clamp(nightMix, 0, 1);
    },
  };
}

/**
 * Extends road & intersection MeshStandardMaterials with dynamic weather-driven wet asphalt:
 * darkens damp tarmac, lowers roughness in organic puddles for crisp neon specular reflections,
 * flattens standing water normals, and ripples puddles during active rain/thunderstorms.
 */
export function applyWetAsphaltShader(mat: THREE.MeshStandardMaterial): WetAsphaltController {
  const uniforms = {
    uWetness: { value: 0.0 },
    uRainTime: { value: 0.0 },
    uNightMix: { value: 0.0 },
  };

  const prevCompile = mat.onBeforeCompile;
  const prevCacheKey = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => `${prevCacheKey ? prevCacheKey() : 'std'}_wet_asphalt_v2`;

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) {
      prevCompile.call(mat, shader, renderer);
    }
    shader.uniforms.uWetness = uniforms.uWetness;
    shader.uniforms.uRainTime = uniforms.uRainTime;
    shader.uniforms.uNightMix = uniforms.uNightMix;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vWetWorldXZ;
varying vec3 vWetViewUp;
`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vec4 _wetWPos = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  _wetWPos = instanceMatrix * _wetWPos;
#endif
_wetWPos = modelMatrix * _wetWPos;
vWetWorldXZ = _wetWPos.xz;
vWetViewUp = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));
`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uWetness;
uniform float uRainTime;
uniform float uNightMix;
varying vec2 vWetWorldXZ;
varying vec3 vWetViewUp;

float wetHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float wetNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(wetHash(i + vec2(0.0, 0.0)), wetHash(i + vec2(1.0, 0.0)), u.x),
    mix(wetHash(i + vec2(0.0, 1.0)), wetHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
float _puddleNoise = wetNoise(vWetWorldXZ * 0.11) * 0.68 + wetNoise(vWetWorldXZ * 0.34) * 0.32;
float _puddleMask = smoothstep(0.56, 0.75, _puddleNoise);
float _wetEff = clamp(uWetness, 0.0, 1.0);
// Keep damp asphalt rich dark charcoal instead of washing out to muddy tan/brown
diffuseColor.rgb *= mix(1.0, mix(0.68, 0.44, _puddleMask), _wetEff);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 0.96, 1.05), _wetEff * 0.35);
`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
// Preserve crisp bitumen grain outside localized puddles so wet roads never turn into a flat oil sheet
roughnessFactor = mix(roughnessFactor, mix(0.42, 0.15, _puddleMask), _wetEff);
`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
if (_wetEff > 0.05) {
  float _camDist = length(vViewPosition);
  float _rippleFade = 1.0 - smoothstep(14.0, 52.0, _camDist);
  float _n1 = wetNoise(vWetWorldXZ * 1.1 + vec2(uRainTime * 0.65, -uRainTime * 0.45));
  float _n2 = wetNoise(vWetWorldXZ * 2.3 - vec2(uRainTime * 0.4, uRainTime * 0.7));
  float _ripple = ((_n1 - 0.5) + (_n2 - 0.5) * 0.5) * 0.022 * _rippleFade;
  vec3 _flatPoolNormal = normalize(vWetViewUp + vec3(_ripple, 0.0, _ripple * 0.8) * step(0.25, _wetEff));
  normal = normalize(mix(normal, _flatPoolNormal, _wetEff * _puddleMask * 0.82));
}
`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
if (_wetEff > 0.08) {
  float _ndv = max(dot(normalize(normal), normalize(vViewPosition)), 0.0);
  float _fresnel = pow(1.0 - _ndv, 2.4);
  if (uNightMix <= 0.08) {
    // Cool silver-blue daytime puddle sky sheen (replaces muddy tan/brown ground glare!)
    totalEmissiveRadiance += vec3(0.14, 0.19, 0.26) * (_puddleMask * _wetEff * _fresnel * 0.34);
  } else {
    float _bandA = wetNoise(vWetWorldXZ * vec2(0.09, 0.24) + vec2(uRainTime * 0.035, 0.0));
    float _bandB = wetNoise(vWetWorldXZ * vec2(0.18, 0.08) - vec2(0.0, uRainTime * 0.025));
    vec3 _neonWarm = vec3(1.0, 0.66, 0.22);
    vec3 _neonCyan = vec3(0.18, 0.86, 1.0);
    vec3 _neonMag = vec3(1.0, 0.28, 0.62);
    vec3 _cityRefl = mix(_neonWarm, _neonCyan, smoothstep(0.32, 0.68, _bandA));
    _cityRefl = mix(_cityRefl, _neonMag, smoothstep(0.62, 0.88, _bandB) * 0.55);
    float _streakIntensity = _puddleMask * _wetEff * uNightMix * _fresnel * (0.35 + 0.65 * _bandA);
    totalEmissiveRadiance += _cityRefl * min(0.28, _streakIntensity * 0.34);
  }
}
`
      );
  };

  return {
    setWetness: (wetness: number, timeSec: number, nightMix?: number) => {
      uniforms.uWetness.value = THREE.MathUtils.clamp(wetness, 0, 1);
      uniforms.uRainTime.value = timeSec;
      if (typeof nightMix === 'number') {
        uniforms.uNightMix.value = THREE.MathUtils.clamp(nightMix, 0, 1);
      }
    },
  };
}
