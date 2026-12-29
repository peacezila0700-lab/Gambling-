import type { WeatherType } from '../types/game';

/**
 * Pure Atmosphere, Lighting, Cloud Variation & Wet-Road PBR Solver (Phase C3).
 * Decoupled from Three.js so transitions and capability reporting are unit-testable.
 *
 * Honesty contract:
 * - No hardware ray tracing is enabled (`rayTracingEnabled: false`).
 * - Screen-space reflections (SSR) are disabled in all default presets (`ssrEnabled: false`).
 * - Wet-road reflections use PBR roughness / envMapIntensity sheen modulation.
 */

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export type DayPhase =
  | 'night'
  | 'dawn'
  | 'sunrise'
  | 'morning'
  | 'midday'
  | 'sunset'
  | 'dusk';

export interface AtmosphereState {
  phase: DayPhase;
  topColor: RgbColor;
  midColor: RgbColor;
  horizonColor: RgbColor;
  sunColor: RgbColor;
  cloudTint: RgbColor;
  hemiSkyColor: RgbColor;
  hemiGroundColor: RgbColor;
  cloudCover: number; // 0..1
  cloudSpeed: number; // shader drift multiplier
  sunIntensity: number;
  hemiIntensity: number;
  fillIntensity: number;
  sunDir: { x: number; y: number; z: number };
  fogDensity: number;
  nightFactor: number; // 0 (full day) .. 1 (full night)
  wetness: number; // 0 (bone dry) .. 1 (soaked storm asphalt)
  rainIntensity: number; // 0..1
  windStrength: number; // 0..1
}

export interface WetRoadMaterialParams {
  wetness: number;
  cityRoughness: number;
  highwayRoughness: number;
  sidewalkRoughness: number;
  cityEnvMapIntensity: number;
  highwayEnvMapIntensity: number;
  cityColorScale: number;
  highwayColorScale: number;
}

export interface RenderingPipelineCapabilities {
  rayTracingEnabled: false;
  ssrEnabled: boolean;
  wetRoadMode: 'pbr_roughness_sheen';
  waterMode: 'fresnel_wave_shader';
  shadowMode: 'csm_or_directional_pcf' | 'disabled_software_gl';
  cloudMode: 'procedural_dome_shader';
}

export function getPipelineCapabilities(
  ssrEnabled: boolean,
  isSoftwareGl: boolean
): RenderingPipelineCapabilities {
  return {
    rayTracingEnabled: false,
    ssrEnabled: ssrEnabled && !isSoftwareGl,
    wetRoadMode: 'pbr_roughness_sheen',
    waterMode: 'fresnel_wave_shader',
    shadowMode: isSoftwareGl ? 'disabled_software_gl' : 'csm_or_directional_pcf',
    cloudMode: 'procedural_dome_shader',
  };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function hexToRgb(hex: number): RgbColor {
  return {
    r: ((hex >> 16) & 255) / 255,
    g: ((hex >> 8) & 255) / 255,
    b: (hex & 255) / 255,
  };
}

function lerpRgb(a: RgbColor, b: RgbColor, t: number): RgbColor {
  const k = clamp01(t);
  return {
    r: lerp(a.r, b.r, k),
    g: lerp(a.g, b.g, k),
    b: lerp(a.b, b.b, k),
  };
}

interface SkyKeyframe {
  hour: number;
  top: RgbColor;
  mid: RgbColor;
  hor: RgbColor;
  sun: RgbColor;
  cloud: RgbColor;
  hemiSky: RgbColor;
  hemiGround: RgbColor;
  sunInt: number;
  hemiInt: number;
  fillInt: number;
  nightFactor: number;
  fogBase: number;
  cloudBase: number;
}

const SKY_KEYFRAMES: SkyKeyframe[] = [
  {
    hour: 0.0,
    top: hexToRgb(0x091326),
    mid: hexToRgb(0x132444),
    hor: hexToRgb(0x213558),
    sun: hexToRgb(0x93c5fd),
    cloud: hexToRgb(0x293548),
    hemiSky: hexToRgb(0x7c9dc7),
    hemiGround: hexToRgb(0x253042),
    sunInt: 0.48,
    hemiInt: 0.44,
    fillInt: 0.24,
    nightFactor: 1.0,
    fogBase: 0.00072,
    cloudBase: 0.22,
  },
  {
    hour: 5.0,
    top: hexToRgb(0x0f1d3a),
    mid: hexToRgb(0x223861),
    hor: hexToRgb(0x47557a),
    sun: hexToRgb(0xa5b4fc),
    cloud: hexToRgb(0x475569),
    hemiSky: hexToRgb(0x8fa7cc),
    hemiGround: hexToRgb(0x323a4a),
    sunInt: 0.56,
    hemiInt: 0.5,
    fillInt: 0.26,
    nightFactor: 0.85,
    fogBase: 0.00068,
    cloudBase: 0.28,
  },
  // Sunrise — cool peach-coral eastern horizon
  {
    hour: 6.2,
    top: hexToRgb(0x2c68ad),
    mid: hexToRgb(0x9bb8da),
    hor: hexToRgb(0xf7c5a3),
    sun: hexToRgb(0xffd8b2),
    cloud: hexToRgb(0xffe1c9),
    hemiSky: hexToRgb(0xf8dfd0),
    hemiGround: hexToRgb(0x5e534b),
    sunInt: 1.32,
    hemiInt: 0.72,
    fillInt: 0.3,
    nightFactor: 0.32,
    fogBase: 0.00058,
    cloudBase: 0.4,
  },
  // Crisp tropical morning (Semi-Stylized Overwatch/Fortnite daylight)
  {
    hour: 8.5,
    top: hexToRgb(0x1152b8),
    mid: hexToRgb(0x3a9bf0),
    hor: hexToRgb(0xaad9ff),
    sun: hexToRgb(0xfff1d6),
    cloud: hexToRgb(0xffffff),
    hemiSky: hexToRgb(0x7dd3fc),
    hemiGround: hexToRgb(0x364d75),
    sunInt: 2.85,
    hemiInt: 0.52,
    fillInt: 0.18,
    nightFactor: 0.0,
    fogBase: 0.00013,
    cloudBase: 0.36,
  },
  // Bright tropical midday (warm cream sun + crisp cool-blue shadows)
  {
    hour: 12.5,
    top: hexToRgb(0x0d47ab),
    mid: hexToRgb(0x3194e8),
    hor: hexToRgb(0xaddcff),
    sun: hexToRgb(0xfff4db),
    cloud: hexToRgb(0xffffff),
    hemiSky: hexToRgb(0x7dd3fc),
    hemiGround: hexToRgb(0x3b4f78),
    sunInt: 3.05,
    hemiInt: 0.55,
    fillInt: 0.2,
    nightFactor: 0.0,
    fogBase: 0.00011,
    cloudBase: 0.38,
  },
  // Late afternoon — golden-hour approach with crisp azure-blue sky & warm sunlight
  {
    hour: 16.5,
    top: hexToRgb(0x1047a4),
    mid: hexToRgb(0x3b8be0),
    hor: hexToRgb(0xd9dcf5),
    sun: hexToRgb(0xffd085),
    cloud: hexToRgb(0xfff0d4),
    hemiSky: hexToRgb(0x8ec5ff),
    hemiGround: hexToRgb(0x3e466e),
    sunInt: 2.75,
    hemiInt: 0.5,
    fillInt: 0.18,
    nightFactor: 0.04,
    fogBase: 0.00015,
    cloudBase: 0.4,
  },
  // Golden-hour sunset — vibrant cobalt zenith + warm amber-coral horizon + violet shadows
  {
    hour: 18.4,
    top: hexToRgb(0x1d388a),
    mid: hexToRgb(0x8f5990),
    hor: hexToRgb(0xff8e4f),
    sun: hexToRgb(0xffa44c),
    cloud: hexToRgb(0xffc08c),
    hemiSky: hexToRgb(0xf0ad8c),
    hemiGround: hexToRgb(0x453559),
    sunInt: 2.1,
    hemiInt: 0.5,
    fillInt: 0.18,
    nightFactor: 0.42,
    fogBase: 0.00024,
    cloudBase: 0.46,
  },
  // Dusk twilight
  {
    hour: 19.6,
    top: hexToRgb(0x16254a),
    mid: hexToRgb(0x3a3b64),
    hor: hexToRgb(0x6e4a5e),
    sun: hexToRgb(0x9fb8f0),
    cloud: hexToRgb(0x4b556b),
    hemiSky: hexToRgb(0x889bc2),
    hemiGround: hexToRgb(0x313647),
    sunInt: 0.62,
    hemiInt: 0.5,
    fillInt: 0.25,
    nightFactor: 0.88,
    fogBase: 0.00072,
    cloudBase: 0.32,
  },
  {
    hour: 24.0,
    top: hexToRgb(0x091326),
    mid: hexToRgb(0x132444),
    hor: hexToRgb(0x213558),
    sun: hexToRgb(0x93c5fd),
    cloud: hexToRgb(0x293548),
    hemiSky: hexToRgb(0x7c9dc7),
    hemiGround: hexToRgb(0x253042),
    sunInt: 0.48,
    hemiInt: 0.44,
    fillInt: 0.24,
    nightFactor: 1.0,
    fogBase: 0.00072,
    cloudBase: 0.22,
  },
];

function classifyDayPhase(hour: number): DayPhase {
  if (hour < 5.0 || hour >= 20.0) return 'night';
  if (hour < 5.8) return 'dawn';
  if (hour < 7.2) return 'sunrise';
  if (hour < 10.5) return 'morning';
  if (hour < 16.8) return 'midday';
  if (hour < 19.0) return 'sunset';
  return 'dusk';
}

export function solveAtmosphereState(
  rawHour: number,
  weather: WeatherType,
  isIndoors = false
): AtmosphereState {
  const hour = ((rawHour % 24) + 24) % 24;
  let k0 = SKY_KEYFRAMES[0];
  let k1 = SKY_KEYFRAMES[1];
  for (let i = 0; i < SKY_KEYFRAMES.length - 1; i++) {
    if (hour >= SKY_KEYFRAMES[i].hour && hour <= SKY_KEYFRAMES[i + 1].hour) {
      k0 = SKY_KEYFRAMES[i];
      k1 = SKY_KEYFRAMES[i + 1];
      break;
    }
  }
  const t = smoothstep(k0.hour, k1.hour, hour);

  let topColor = lerpRgb(k0.top, k1.top, t);
  let midColor = lerpRgb(k0.mid, k1.mid, t);
  let horizonColor = lerpRgb(k0.hor, k1.hor, t);
  let sunColor = lerpRgb(k0.sun, k1.sun, t);
  let cloudTint = lerpRgb(k0.cloud, k1.cloud, t);
  const hemiSkyColor = lerpRgb(k0.hemiSky, k1.hemiSky, t);
  const hemiGroundColor = lerpRgb(k0.hemiGround, k1.hemiGround, t);
  let sunIntensity = lerp(k0.sunInt, k1.sunInt, t);
  let hemiIntensity = lerp(k0.hemiInt, k1.hemiInt, t);
  const fillIntensity = lerp(k0.fillInt, k1.fillInt, t);
  const nightFactor = lerp(k0.nightFactor, k1.nightFactor, t);
  let fogDensity = lerp(k0.fogBase, k1.fogBase, t);
  let cloudCover = lerp(k0.cloudBase, k1.cloudBase, t);
  let cloudSpeed = 1.0;
  let wetness = 0;
  let rainIntensity = 0;
  let windStrength = 0.2;

  const overcastDark = hexToRgb(0x3f4c5e);
  const overcastMid = hexToRgb(0x6b7b91);
  const overcastHor = hexToRgb(0x9aa9bd);

  if (weather === 'cloudy') {
    topColor = lerpRgb(topColor, overcastDark, 0.26);
    midColor = lerpRgb(midColor, overcastMid, 0.3);
    horizonColor = lerpRgb(horizonColor, overcastHor, 0.28);
    cloudTint = lerpRgb(cloudTint, hexToRgb(0xb8c4d4), 0.55);
    sunIntensity *= 0.84;
    cloudCover = Math.max(cloudCover, 0.68);
    cloudSpeed = 1.35;
    fogDensity *= 1.18;
    windStrength = 0.38;
  } else if (weather === 'fog') {
    const fogCol = hexToRgb(0xcad5e0);
    topColor = lerpRgb(topColor, fogCol, 0.48);
    midColor = lerpRgb(midColor, fogCol, 0.62);
    horizonColor = lerpRgb(horizonColor, fogCol, 0.72);
    sunIntensity *= 0.68;
    cloudCover = Math.max(cloudCover, 0.76);
    fogDensity = Math.max(fogDensity * 2.8, 0.0018);
    wetness = 0.28;
    windStrength = 0.12;
  } else if (weather === 'rain') {
    topColor = lerpRgb(topColor, overcastDark, 0.5);
    midColor = lerpRgb(midColor, overcastMid, 0.54);
    horizonColor = lerpRgb(horizonColor, overcastHor, 0.56);
    sunColor = lerpRgb(sunColor, hexToRgb(0xcbd5e1), 0.45);
    cloudTint = lerpRgb(cloudTint, hexToRgb(0x8898ab), 0.72);
    sunIntensity *= 0.62;
    hemiIntensity *= 0.92;
    cloudCover = 0.86;
    cloudSpeed = 2.0;
    fogDensity = Math.max(fogDensity * 1.9, 0.00118);
    wetness = 0.82;
    rainIntensity = 0.78;
    windStrength = 0.68;
  } else if (weather === 'thunderstorm') {
    const stormTop = hexToRgb(0x1f293b);
    const stormMid = hexToRgb(0x37475d);
    const stormHor = hexToRgb(0x64748b);
    topColor = lerpRgb(topColor, stormTop, 0.72);
    midColor = lerpRgb(midColor, stormMid, 0.72);
    horizonColor = lerpRgb(horizonColor, stormHor, 0.68);
    sunColor = lerpRgb(sunColor, hexToRgb(0x94a3b8), 0.6);
    cloudTint = hexToRgb(0x526175);
    sunIntensity *= 0.46;
    hemiIntensity *= 0.82;
    cloudCover = 0.96;
    cloudSpeed = 2.9;
    fogDensity = Math.max(fogDensity * 2.35, 0.00148);
    wetness = 1.0;
    rainIntensity = 1.0;
    windStrength = 0.95;
  }

  // Sun arc: east (+X) at sunrise -> overhead at noon -> west (-X) at sunset
  const dayAngle = ((hour - 6.0) / 13.0) * Math.PI;
  const sunElev = Math.sin(dayAngle);
  const sunAz = Math.cos(dayAngle);
  const rawX = lerp(sunAz * 0.78, -0.4, nightFactor);
  const rawY = lerp(Math.max(0.28, sunElev * 0.92), 0.58, nightFactor);
  const rawZ = 0.52;
  const len = Math.hypot(rawX, rawY, rawZ) || 1;

  let finalFillIntensity = fillIntensity;
  if (isIndoors) {
    fogDensity = 0.0001;
    // Calibrated architectural interior lighting: prevents outdoor noon sun from blowing out white shirts & faces!
    sunIntensity = Math.min(sunIntensity, 0.56);
    hemiIntensity = Math.min(hemiIntensity, 0.54);
    finalFillIntensity = Math.min(fillIntensity, 0.24);
  }

  return {
    phase: classifyDayPhase(hour),
    topColor,
    midColor,
    horizonColor,
    sunColor,
    cloudTint,
    hemiSkyColor,
    hemiGroundColor,
    cloudCover: clamp01(cloudCover),
    cloudSpeed,
    sunIntensity,
    hemiIntensity,
    fillIntensity: finalFillIntensity,
    sunDir: { x: rawX / len, y: rawY / len, z: rawZ / len },
    fogDensity,
    nightFactor: clamp01(nightFactor),
    wetness: clamp01(wetness),
    rainIntensity: clamp01(rainIntensity),
    windStrength: clamp01(windStrength),
  };
}

/**
 * Computes honest PBR material parameters for wet vs dry roads.
 * Uses roughness & envMapIntensity specular sheen modulation (not hardware RT or SSR).
 */
export function resolveWetRoadParams(wetnessRaw: number): WetRoadMaterialParams {
  const w = clamp01(wetnessRaw);
  return {
    wetness: w,
    cityRoughness: lerp(0.86, 0.28, w),
    highwayRoughness: lerp(0.82, 0.25, w),
    sidewalkRoughness: lerp(0.88, 0.36, w),
    cityEnvMapIntensity: lerp(0.45, 1.25, w),
    highwayEnvMapIntensity: lerp(0.48, 1.35, w),
    cityColorScale: lerp(1.0, 0.7, w),
    highwayColorScale: lerp(1.0, 0.68, w),
  };
}
