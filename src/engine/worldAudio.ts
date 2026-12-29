import { EngineSwapId, EvSoundProfile } from '../types/game';

export interface VehicleAudioTelemetry {
  inVehicle: boolean;
  engineOn: boolean;
  isEv: boolean;
  engineSwap: EngineSwapId;
  modelId?: string;
  bodyStyle?: string;
  camStage?: number;
  exhaustTune?: 'street' | 'straight' | 'antilag';
  evSoundProfile?: EvSoundProfile;
  rpm: number;
  redlineRpm: number;
  speedKmH: number;
  throttle: number; // -1..1
  boostPsi: number;
  nosActive: boolean;
  evBoostActive: boolean;
  evPowerKw: number;
  wheelSlipRatio: number; // 0..1
  isBurnout: boolean;
  isRevving?: boolean;
  isBackfiring?: boolean;
  gear?: number;
  wantedLevel: number;
}

export interface ComputedVehicleAudioLevels {
  active: boolean;
  masterVol: number;
  iceVol: number;
  evVol: number;
  evAvasVol: number;
  boostVol: number;
  screechVol: number;
  sirenVol: number;
  rpmNorm: number;
}

export interface WorldAudioDebugState {
  started: boolean;
  ctxState: string;
  muted: boolean;
  masterGain: number;
  iceGain: number;
  evGain: number;
  evAvasGain: number;
  lastSpeedKmH: number;
  lastRpm: number;
  active: boolean;
}

export const TARGET_MASTER_GAIN = 0.56;

export function computeVehicleAudioLevels(
  t: VehicleAudioTelemetry,
  muted: boolean,
  limiterGate = 1.0
): ComputedVehicleAudioLevels {
  const active = Boolean(t.inVehicle && t.engineOn && !muted);
  const sirenVol =
    !muted && t.wantedLevel >= 1 ? Math.min(0.095, 0.032 + t.wantedLevel * 0.013) : 0;

  if (!active) {
    return {
      active: false,
      masterVol: muted ? 0 : TARGET_MASTER_GAIN,
      iceVol: 0,
      evVol: 0,
      evAvasVol: 0,
      boostVol: 0,
      screechVol: 0,
      sirenVol,
      rpmNorm: 0,
    };
  }

  const absThrottle = Math.abs(t.throttle);
  const rpmNorm = Math.max(0, Math.min(1.15, t.rpm / Math.max(6000, t.redlineRpm)));
  const slip = t.isBurnout ? 0.95 : Math.max(0, t.wheelSlipRatio - 0.24) * 1.3;
  const screechVol = slip > 0.06 ? Math.min(0.19, slip * 0.16) : 0;

  if (t.isEv) {
    const absKmh = Math.abs(t.speedKmH);
    const speedNorm = Math.min(1.2, absKmh / 240);
    const powerAbs = Math.min(1.2, Math.abs(t.evPowerKw) / 550);
    const evProfileMult = t.evSoundProfile === 'stealth_silent' ? 0.48 : 1.0;
    let evAvasVol = 0;
    if (absKmh >= 1 && absKmh <= 34) {
      const avasFade = absKmh < 24 ? 1 : (34 - absKmh) / 10;
      evAvasVol = 0.065 * avasFade * (t.evSoundProfile === 'stealth_silent' ? 0.72 : 1.0);
    }
    const evVol =
      (absKmh < 1.5 && powerAbs < 0.05
        ? 0.032
        : Math.min(0.28, 0.045 + speedNorm * 0.11 + powerAbs * 0.11 + (t.evBoostActive ? 0.08 : 0))) *
      evProfileMult;
    return {
      active: true,
      masterVol: TARGET_MASTER_GAIN,
      iceVol: 0,
      evVol,
      evAvasVol,
      boostVol: t.evBoostActive ? 0.16 : 0,
      screechVol,
      sirenVol,
      rpmNorm,
    };
  }

  const exhaustGainBoost = t.exhaustTune === 'antilag' ? 1.12 : t.exhaustTune === 'straight' ? 1.07 : 1.0;
  const iceVol =
    Math.min(0.4, (0.12 + rpmNorm * 0.155 + absThrottle * 0.11 + (t.nosActive ? 0.06 : 0)) * exhaustGainBoost) *
    limiterGate;
  return {
    active: true,
    masterVol: TARGET_MASTER_GAIN,
    iceVol,
    evVol: 0,
    evAvasVol: 0,
    boostVol: t.nosActive ? 0.22 : 0,
    screechVol,
    sirenVol,
    rpmNorm,
  };
}

export interface EngineAcousticProfile {
  signatureId: string;
  cyl: number;
  mainWave: OscillatorType;
  subWave: OscillatorType;
  harmWave: OscillatorType;
  /** Custom Fourier partial amplitudes [1st, 2nd, 3rd, ...] for warm natural combustion waves instead of buzzy sawtooth */
  harmonics: number[];
  subRatio: number;
  harmRatio: number;
  detuneRatio: number;
  /** Chest / muffler low-mid body resonance Hz */
  bodyFormantHz: number;
  /** Header / singing exhaust formant Hz */
  formantHz: number;
  formantQ: number;
  timbreCutoff: number;
  gritGain: number;
  /** Rhythmic combustion chop depth at idle (0.18..0.46) */
  lopeDepth: number;
  /** Firing cadence multiplier for rhythmic pulse (Hz = RPM/60 * lopeOrder) */
  lopeOrder: number;
  /** Soft tube saturation drive (10..18 keeps tone musical instead of fuzzy) */
  clipDrive: number;
  superchargerWhine: boolean;
  vtecRpm?: number;
}

const ACOUSTIC_PROFILES: Record<string, EngineAcousticProfile> = {
  k20_vtec: {
    signatureId: 'k20_vtec',
    cyl: 4,
    mainWave: 'sawtooth',
    subWave: 'triangle',
    harmWave: 'triangle',
    harmonics: [1.0, 0.62, 0.34, 0.26, 0.14, 0.1, 0.05],
    subRatio: 0.5,
    harmRatio: 2.0,
    detuneRatio: 1.005,
    bodyFormantHz: 175,
    formantHz: 620,
    formantQ: 2.6,
    timbreCutoff: 1.32,
    gritGain: 0.2,
    lopeDepth: 0.26,
    lopeOrder: 0.62,
    clipDrive: 13,
    superchargerWhine: false,
    vtecRpm: 5800,
  },
  ej25_boxer: {
    // Classic Subaru unequal-length header flat-4 Boxer "ตุ๊บ-ตุ๊บ" rumble!
    signatureId: 'ej25_boxer',
    cyl: 4,
    mainWave: 'sawtooth',
    subWave: 'triangle',
    harmWave: 'triangle',
    harmonics: [1.0, 0.85, 0.48, 0.18, 0.12, 0.06],
    subRatio: 0.485,
    harmRatio: 1.5,
    detuneRatio: 0.968,
    bodyFormantHz: 118,
    formantHz: 270,
    formantQ: 3.1,
    timbreCutoff: 0.86,
    gritGain: 0.28,
    lopeDepth: 0.42,
    lopeOrder: 0.5,
    clipDrive: 15,
    superchargerWhine: false,
  },
  porsche_flat6: {
    // Porsche 911 GT3 naturally-aspirated metallic Flat-6 wail!
    signatureId: 'porsche_flat6',
    cyl: 6,
    mainWave: 'sawtooth',
    subWave: 'triangle',
    harmWave: 'triangle',
    harmonics: [1.0, 0.55, 0.72, 0.24, 0.2, 0.14, 0.08],
    subRatio: 0.5,
    harmRatio: 1.5,
    detuneRatio: 1.006,
    bodyFormantHz: 165,
    formantHz: 710,
    formantQ: 3.0,
    timbreCutoff: 1.44,
    gritGain: 0.22,
    lopeDepth: 0.28,
    lopeOrder: 0.65,
    clipDrive: 12,
    superchargerWhine: false,
  },
  rotary_13b: {
    // RX-7 13B Twin-Rotor iconic brap-brap-brap idle into silky high-RPM sing
    signatureId: 'rotary_13b',
    cyl: 6,
    mainWave: 'sawtooth',
    subWave: 'triangle',
    harmWave: 'sawtooth',
    harmonics: [1.0, 0.42, 0.78, 0.22, 0.26, 0.16, 0.1],
    subRatio: 0.5,
    harmRatio: 3.0,
    detuneRatio: 1.011,
    bodyFormantHz: 190,
    formantHz: 860,
    formantQ: 3.3,
    timbreCutoff: 1.52,
    gritGain: 0.24,
    lopeDepth: 0.46,
    lopeOrder: 0.46,
    clipDrive: 14,
    superchargerWhine: false,
  },
  inline6_sport: {
    // 2JZ-GTE / RB26DETT / BMW M4 S58 velvety singing straight-6 harmonic resonance
    signatureId: 'inline6_sport',
    cyl: 6,
    mainWave: 'sawtooth',
    subWave: 'triangle',
    harmWave: 'triangle',
    harmonics: [1.0, 0.68, 0.58, 0.22, 0.16, 0.11, 0.05],
    subRatio: 0.5,
    harmRatio: 1.5,
    detuneRatio: 1.004,
    bodyFormantHz: 148,
    formantHz: 510,
    formantQ: 2.7,
    timbreCutoff: 1.24,
    gritGain: 0.2,
    lopeDepth: 0.25,
    lopeOrder: 0.58,
    clipDrive: 12,
    superchargerWhine: false,
  },
  v6_twinturbo: {
    // Nissan GT-R R35 VR38DETT / NSX guttural twin-turbo V6 trumpet growl
    signatureId: 'v6_twinturbo',
    cyl: 6,
    mainWave: 'sawtooth',
    subWave: 'triangle',
    harmWave: 'triangle',
    harmonics: [1.0, 0.72, 0.52, 0.28, 0.16, 0.08],
    subRatio: 0.5,
    harmRatio: 1.5,
    detuneRatio: 0.992,
    bodyFormantHz: 142,
    formantHz: 460,
    formantQ: 2.8,
    timbreCutoff: 1.18,
    gritGain: 0.25,
    lopeDepth: 0.3,
    lopeOrder: 0.56,
    clipDrive: 14,
    superchargerWhine: false,
  },
  diesel_30_turbo: {
    // Heavy low-end torque diesel rhythmic clatter & chesty turbo spool
    signatureId: 'diesel_30_turbo',
    cyl: 4,
    mainWave: 'sawtooth',
    subWave: 'triangle',
    harmWave: 'triangle',
    harmonics: [1.0, 0.9, 0.36, 0.28, 0.16, 0.08],
    subRatio: 0.5,
    harmRatio: 2.5,
    detuneRatio: 0.985,
    bodyFormantHz: 96,
    formantHz: 220,
    formantQ: 2.4,
    timbreCutoff: 0.74,
    gritGain: 0.32,
    lopeDepth: 0.38,
    lopeOrder: 0.48,
    clipDrive: 16,
    superchargerWhine: false,
  },
  v8_crossplane: {
    // Cross-plane AMG / Muscle V8 deep thunderous rhythmic burble (ตุ๊บ-ตุ๊บ-ตุ๊บ!)
    signatureId: 'v8_crossplane',
    cyl: 8,
    mainWave: 'sawtooth',
    subWave: 'triangle',
    harmWave: 'triangle',
    harmonics: [1.0, 0.78, 0.44, 0.34, 0.18, 0.12, 0.06],
    subRatio: 0.375,
    harmRatio: 1.5,
    detuneRatio: 0.978,
    bodyFormantHz: 112,
    formantHz: 310,
    formantQ: 3.0,
    timbreCutoff: 0.96,
    gritGain: 0.27,
    lopeDepth: 0.4,
    lopeOrder: 0.52,
    clipDrive: 15,
    superchargerWhine: false,
  },
  v8_flatplane: {
    // Ferrari F8 / McLaren 720S singing Italian flat-plane V8 crescendo!
    signatureId: 'v8_flatplane',
    cyl: 8,
    mainWave: 'sawtooth',
    subWave: 'triangle',
    harmWave: 'triangle',
    harmonics: [1.0, 0.58, 0.64, 0.34, 0.22, 0.16, 0.1],
    subRatio: 0.5,
    harmRatio: 2.0,
    detuneRatio: 1.005,
    bodyFormantHz: 162,
    formantHz: 780,
    formantQ: 3.1,
    timbreCutoff: 1.48,
    gritGain: 0.22,
    lopeDepth: 0.28,
    lopeOrder: 0.68,
    clipDrive: 12,
    superchargerWhine: false,
  },
  v8_supercharged: {
    // Hellcat-style muscle V8 deep cam chop + high-pitched roots supercharger whine!
    signatureId: 'v8_supercharged',
    cyl: 8,
    mainWave: 'sawtooth',
    subWave: 'triangle',
    harmWave: 'triangle',
    harmonics: [1.0, 0.84, 0.48, 0.36, 0.2, 0.12],
    subRatio: 0.375,
    harmRatio: 1.5,
    detuneRatio: 0.972,
    bodyFormantHz: 108,
    formantHz: 330,
    formantQ: 3.1,
    timbreCutoff: 1.04,
    gritGain: 0.3,
    lopeDepth: 0.44,
    lopeOrder: 0.5,
    clipDrive: 16,
    superchargerWhine: true,
  },
  v10_huracan: {
    // Exotic odd-firing V10 Lamborghini/Audi F1-like musical howl!
    signatureId: 'v10_huracan',
    cyl: 10,
    mainWave: 'sawtooth',
    subWave: 'triangle',
    harmWave: 'triangle',
    harmonics: [1.0, 0.48, 0.72, 0.26, 0.34, 0.16, 0.12],
    subRatio: 0.5,
    harmRatio: 2.5,
    detuneRatio: 1.007,
    bodyFormantHz: 178,
    formantHz: 810,
    formantQ: 3.2,
    timbreCutoff: 1.5,
    gritGain: 0.21,
    lopeDepth: 0.28,
    lopeOrder: 0.66,
    clipDrive: 12,
    superchargerWhine: false,
  },
  v12_svj: {
    // Lamborghini V12 / Bugatti W16 opera-grade harmonic crescendo!
    signatureId: 'v12_svj',
    cyl: 12,
    mainWave: 'sawtooth',
    subWave: 'triangle',
    harmWave: 'triangle',
    harmonics: [1.0, 0.64, 0.74, 0.28, 0.22, 0.24, 0.12, 0.08],
    subRatio: 0.5,
    harmRatio: 2.0,
    detuneRatio: 1.004,
    bodyFormantHz: 185,
    formantHz: 960,
    formantQ: 3.4,
    timbreCutoff: 1.62,
    gritGain: 0.2,
    lopeDepth: 0.24,
    lopeOrder: 0.72,
    clipDrive: 11,
    superchargerWhine: false,
  },
  bike_i4_1000: {
    // 14,500 RPM Litre Superbike screaming inline-4
    signatureId: 'bike_i4_1000',
    cyl: 4,
    mainWave: 'sawtooth',
    subWave: 'triangle',
    harmWave: 'triangle',
    harmonics: [1.0, 0.62, 0.52, 0.32, 0.22, 0.16, 0.1],
    subRatio: 0.5,
    harmRatio: 2.0,
    detuneRatio: 1.008,
    bodyFormantHz: 210,
    formantHz: 1050,
    formantQ: 3.1,
    timbreCutoff: 1.68,
    gritGain: 0.19,
    lopeDepth: 0.22,
    lopeOrder: 0.74,
    clipDrive: 12,
    superchargerWhine: false,
  },
  sport_i4: {
    // Refined warm street/sport 4-cylinder with rhythmic idle pulse
    signatureId: 'sport_i4',
    cyl: 4,
    mainWave: 'sawtooth',
    subWave: 'triangle',
    harmWave: 'triangle',
    harmonics: [1.0, 0.66, 0.36, 0.2, 0.12, 0.06],
    subRatio: 0.5,
    harmRatio: 2.0,
    detuneRatio: 1.004,
    bodyFormantHz: 145,
    formantHz: 430,
    formantQ: 2.4,
    timbreCutoff: 1.06,
    gritGain: 0.18,
    lopeDepth: 0.26,
    lopeOrder: 0.54,
    clipDrive: 12,
    superchargerWhine: false,
  },
};

/**
 * Resolves the authentic harmonic engine acoustic signature from either an installed Engine Swap
 * OR the vehicle's factory modelId / bodyStyle when running its stock engine!
 */
export function resolveEngineAcousticProfile(
  swap: EngineSwapId,
  modelId?: string,
  bodyStyle?: string
): EngineAcousticProfile {
  switch (swap) {
    case 'k20_vtec':
      return ACOUSTIC_PROFILES.k20_vtec;
    case 'ej25_boxer':
      return ACOUSTIC_PROFILES.ej25_boxer;
    case 'rotary_13b':
      return ACOUSTIC_PROFILES.rotary_13b;
    case '2jz_gte':
    case 'rb26_dett':
      return ACOUSTIC_PROFILES.inline6_sport;
    case 'diesel_30_turbo':
      return ACOUSTIC_PROFILES.diesel_30_turbo;
    case 'v8_biturbo':
      return ACOUSTIC_PROFILES.v8_crossplane;
    case 'v8_supercharged':
      return ACOUSTIC_PROFILES.v8_supercharged;
    case 'v10_huracan':
      return ACOUSTIC_PROFILES.v10_huracan;
    case 'v12_svj':
      return ACOUSTIC_PROFILES.v12_svj;
    case 'bike_i4_1000':
      return ACOUSTIC_PROFILES.bike_i4_1000;
    default:
      break;
  }

  const m = (modelId ?? '').toLowerCase();
  if (bodyStyle === 'bike' || /ducati|kawasaki|yamaha|honda_cbr|vespa|bike|moto|pcx|adv|r1|h2/.test(m)) {
    return ACOUSTIC_PROFILES.bike_i4_1000;
  }
  if (/lambo|revuelto|aventador|bugatti|chiron|pagani|rolls|spectre|v12|w16|aston/.test(m)) {
    return ACOUSTIC_PROFILES.v12_svj;
  }
  if (/huracan|r8|v10|lfa/.test(m)) {
    return ACOUSTIC_PROFILES.v10_huracan;
  }
  if (/ferrari|f8|sf90|mclaren|720s|koenigsegg/.test(m)) {
    return ACOUSTIC_PROFILES.v8_flatplane;
  }
  if (/porsche|911|gt3|cayman/.test(m)) {
    return ACOUSTIC_PROFILES.porsche_flat6;
  }
  if (/gtr|r35|nsx|370z|400z/.test(m)) {
    return ACOUSTIC_PROFILES.v6_twinturbo;
  }
  if (/supra|bmw|m4|m3|skyline|rb26|2jz/.test(m)) {
    return ACOUSTIC_PROFILES.inline6_sport;
  }
  if (/amg|g63|mustang|camaro|corvette|challenger|dodge|urus|bentley|m5|m8|v8/.test(m)) {
    return ACOUSTIC_PROFILES.v8_crossplane;
  }
  if (/subaru|wrx|sti|brz|86/.test(m)) {
    return ACOUSTIC_PROFILES.ej25_boxer;
  }
  if (/rx7|rx8|rotary/.test(m)) {
    return ACOUSTIC_PROFILES.rotary_13b;
  }
  if (bodyStyle === 'pickup' || /hilux|ranger|revo|dmax|triton|fortuner|pajero|diesel/.test(m)) {
    return ACOUSTIC_PROFILES.diesel_30_turbo;
  }
  if (bodyStyle === 'supercar') {
    return ACOUSTIC_PROFILES.v8_flatplane;
  }
  if (bodyStyle === 'coupe' || /civic|type_r|gr_yaris/.test(m)) {
    return ACOUSTIC_PROFILES.k20_vtec;
  }
  return ACOUSTIC_PROFILES.sport_i4;
}

function makeSoftClipCurve(drive = 13): Float32Array<ArrayBuffer> {
  const n = 256;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    // Warm asymmetric tube-style soft saturation (rich even+odd harmonics without harsh digital fuzz)
    const shaped = Math.tanh(x * (1.2 + drive * 0.14)) + 0.08 * Math.tanh(x * x * 1.4);
    curve[i] = Math.max(-1, Math.min(1, shaped));
  }
  return curve;
}

function createCombustionWave(ctx: AudioContext, harmonics: number[]): PeriodicWave | null {
  if (typeof ctx.createPeriodicWave !== 'function') return null;
  try {
    const len = harmonics.length + 1;
    const real = new Float32Array(len);
    const imag = new Float32Array(len);
    for (let i = 0; i < harmonics.length; i++) {
      // Slight phase blend between cosine and sine gives organic combustion pulse attack
      imag[i + 1] = harmonics[i];
      real[i + 1] = harmonics[i] * (i % 2 === 0 ? 0.16 : -0.1);
    }
    return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  } catch {
    return null;
  }
}

export interface RevPreviewOptions {
  isEv: boolean;
  engineSwap: EngineSwapId;
  modelId?: string;
  bodyStyle?: string;
  redlineRpm?: number;
  camStage?: number;
  exhaustTune?: 'street' | 'straight' | 'antilag';
  evSoundProfile?: EvSoundProfile;
}

/**
 * Pure Web Audio API real-time Multi-Engine Automotive & Open-World Sound Synthesizer.
 * - Custom PeriodicWave harmonic spectra + model-aware stock acoustic profiles (V12, Flat-Plane V8, Cross-Plane V8, Flat-6, I6, V10, Rotary, Boxer, Superbike)
 * - Authentic rhythmic combustion firing cadence & cam lope modulating BOTH gain and exhaust lowpass cutoff
 * - Dual exhaust formants (warm chest muffler + singing header resonance) & rhythmic multi-pulse overrun burble
 * - 4 selectable EV Sound Profiles (Taycan Sport, Rimac Turbine, Cyber Bass, Stealth Silent) + pedestrian AVAS
 * - Live Garage Rev Preview auditioning (`playRevPreview`)
 */
export class WorldAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  // Continuous ICE nodes
  private iceMainOsc: OscillatorNode | null = null;
  private iceDetuneOsc: OscillatorNode | null = null;
  private iceSubOsc: OscillatorNode | null = null;
  private iceHarmOsc: OscillatorNode | null = null;
  private iceShaper: WaveShaperNode | null = null;
  private iceBodyFormant: BiquadFilterNode | null = null;
  private iceFormant: BiquadFilterNode | null = null;
  private iceFilter: BiquadFilterNode | null = null;
  private iceMufflerShelf: BiquadFilterNode | null = null;
  private iceLopeGain: GainNode | null = null;
  private icePulseOsc: OscillatorNode | null = null;
  private icePulseGain: GainNode | null = null;
  private iceFilterModGain: GainNode | null = null;
  private iceGain: GainNode | null = null;
  private exhaustNoiseSrc: AudioBufferSourceNode | null = null;
  private exhaustNoiseFilter: BiquadFilterNode | null = null;
  private exhaustNoiseGain: GainNode | null = null;
  private scWhineOsc: OscillatorNode | null = null;
  private scWhineGain: GainNode | null = null;
  private activeSignatureId = '';
  private waveCache = new Map<string, PeriodicWave | null>();
  private prevGear = 1;
  private shiftCutUntilMs = 0;

  // Continuous EV nodes (Inverter + Sub-Chord + AVAS pedestrian hum)
  private evWhineOsc: OscillatorNode | null = null;
  private evHarmOsc: OscillatorNode | null = null;
  private evSubOsc: OscillatorNode | null = null;
  private evSubGain: GainNode | null = null;
  private evAvasOsc: OscillatorNode | null = null;
  private evAvasGain: GainNode | null = null;
  private evGain: GainNode | null = null;

  // Turbo & Boost nodes
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private boostNoiseSrc: AudioBufferSourceNode | null = null;
  private boostFilter: BiquadFilterNode | null = null;
  private boostGain: GainNode | null = null;

  // Tire screech nodes
  private screechSrc: AudioBufferSourceNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private screechGain: GainNode | null = null;

  // Police siren node
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;

  // High-speed aerodynamic wind rush & tire road-rolling layer
  private windNoiseSrc: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private started = false;
  private prevBoostPsi = 0;
  private prevThrottle = 0;
  private prevNosActive = false;
  private lastBackfireMs = 0;
  private lastBurbleMs = 0;
  private lastBovMs = 0;
  private sirenPhase = 0;
  private limiterPhase = 0;
  private visibilityBound = false;
  private suspendedForBackground = false;
  private paused = false;
  private onVisibilityChange: (() => void) | null = null;
  private onPageHide: (() => void) | null = null;
  private onPageShow: (() => void) | null = null;
  private onBeforeUnload: (() => void) | null = null;
  private onFreeze: (() => void) | null = null;
  private lastDebugState: WorldAudioDebugState = {
    started: false,
    ctxState: 'uninitialized',
    muted: false,
    masterGain: 0,
    iceGain: 0,
    evGain: 0,
    evAvasGain: 0,
    lastSpeedKmH: 0,
    lastRpm: 0,
    active: false,
  };

  private publishDebugState(partial?: Partial<WorldAudioDebugState>): void {
    this.lastDebugState = {
      ...this.lastDebugState,
      started: this.started,
      ctxState: this.ctx ? this.ctx.state : 'uninitialized',
      muted: this.muted,
      ...partial,
    };
    if (typeof window !== 'undefined') {
      (window as unknown as Record<string, unknown>).__bkkAudioDebug = this.lastDebugState;
    }
  }

  public getDebugState(): WorldAudioDebugState {
    return {
      ...this.lastDebugState,
      started: this.started,
      ctxState: this.ctx ? this.ctx.state : 'uninitialized',
      muted: this.muted,
    };
  }

  private isDocumentHidden(): boolean {
    return typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden');
  }

  private canResumeAudio(): boolean {
    return !this.muted && !this.paused && !this.suspendedForBackground && !this.isDocumentHidden();
  }

  private zeroAllContinuousGainsInstant(): void {
    if (!this.ctx || !this.started) return;
    const now = this.ctx.currentTime;
    const zeroParam = (node: GainNode | null) => {
      if (!node) return;
      try {
        node.gain.cancelScheduledValues?.(now);
        node.gain.setValueAtTime(0, now);
      } catch {
        // Fallback for minimal mock params
        node.gain.setTargetAtTime(0, now, 0.001);
      }
    };
    zeroParam(this.iceGain);
    zeroParam(this.exhaustNoiseGain);
    zeroParam(this.scWhineGain);
    zeroParam(this.evGain);
    zeroParam(this.evAvasGain);
    zeroParam(this.turboGain);
    zeroParam(this.boostGain);
    zeroParam(this.screechGain);
    zeroParam(this.sirenGain);
    zeroParam(this.windGain);
  }

  private bindLifecycleListeners(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined' || this.visibilityBound) return;
    this.visibilityBound = true;
    this.onVisibilityChange = () => {
      if (this.isDocumentHidden()) {
        this.suspendForBackground();
      } else {
        this.resumeFromBackground();
      }
    };
    this.onPageHide = () => {
      this.suspendForBackground();
    };
    this.onPageShow = () => {
      if (!this.isDocumentHidden()) {
        this.resumeFromBackground();
      }
    };
    this.onBeforeUnload = () => {
      this.suspendForBackground();
    };
    this.onFreeze = () => {
      this.suspendForBackground();
    };
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('freeze', this.onFreeze);
    window.addEventListener('pagehide', this.onPageHide);
    window.addEventListener('pageshow', this.onPageShow);
    window.addEventListener('beforeunload', this.onBeforeUnload);
  }

  private unbindLifecycleListeners(): void {
    if (!this.visibilityBound) return;
    this.visibilityBound = false;
    if (typeof document !== 'undefined') {
      if (this.onVisibilityChange) document.removeEventListener('visibilitychange', this.onVisibilityChange);
      if (this.onFreeze) document.removeEventListener('freeze', this.onFreeze);
    }
    if (typeof window !== 'undefined') {
      if (this.onPageHide) window.removeEventListener('pagehide', this.onPageHide);
      if (this.onPageShow) window.removeEventListener('pageshow', this.onPageShow);
      if (this.onBeforeUnload) window.removeEventListener('beforeunload', this.onBeforeUnload);
    }
    this.onVisibilityChange = null;
    this.onPageHide = null;
    this.onPageShow = null;
    this.onBeforeUnload = null;
    this.onFreeze = null;
  }

  public unlock(AudioCtxOverride?: typeof AudioContext): boolean {
    if (typeof window === 'undefined' && !AudioCtxOverride) return false;
    if (this.isDocumentHidden()) return false;
    try {
      this.suspendedForBackground = false;
      if (!this.ctx) {
        const g = (typeof window !== 'undefined' ? window : globalThis) as unknown as {
          AudioContext?: typeof AudioContext;
          webkitAudioContext?: typeof AudioContext;
        };
        const AudioCtx = AudioCtxOverride || g.AudioContext || g.webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();
      }
      if (!this.started) {
        this.initGraph(this.ctx);
      }
      if (this.ctx.state === 'suspended' && this.canResumeAudio()) {
        void this.ctx
          .resume()
          .then(() => {
            if (this.masterGain && this.ctx && this.canResumeAudio()) {
              this.masterGain.gain.setTargetAtTime(TARGET_MASTER_GAIN, this.ctx.currentTime, 0.04);
            }
            this.publishDebugState();
          })
          .catch(() => {
            // Ignore autoplay / lifecycle resume rejections
          });
      }
      this.bindLifecycleListeners();
      this.publishDebugState();
      return this.started;
    } catch {
      return false;
    }
  }

  public setMuted(next: boolean): void {
    this.muted = next;
    if (!next && !this.isDocumentHidden() && !this.paused && !this.suspendedForBackground) {
      this.unlock();
    }
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      if (next) {
        this.masterGain.gain.cancelScheduledValues?.(now);
        this.masterGain.gain.setValueAtTime(0, now);
        this.zeroAllContinuousGainsInstant();
      } else if (this.canResumeAudio()) {
        this.masterGain.gain.setTargetAtTime(TARGET_MASTER_GAIN, now, 0.04);
      }
    }
    this.publishDebugState({
      muted: next,
      masterGain: next ? 0 : this.canResumeAudio() ? TARGET_MASTER_GAIN : 0,
      ...(next ? { iceGain: 0, evGain: 0, evAvasGain: 0, active: false } : {}),
    });
  }

  public setPaused(next: boolean): void {
    if (this.paused === next) return;
    this.paused = next;
    if (next) {
      this.silence(true);
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues?.(now);
        this.masterGain.gain.setValueAtTime(0, now);
      }
      if (this.ctx && this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
        void this.ctx
          .suspend()
          .then(() => this.publishDebugState())
          .catch(() => {
            // Ignore suspend errors
          });
      }
      this.publishDebugState({ masterGain: 0, iceGain: 0, evGain: 0, evAvasGain: 0, active: false });
    } else if (this.canResumeAudio()) {
      this.resumeFromBackground();
    }
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public suspendForBackground(): void {
    this.suspendedForBackground = true;
    this.silence(true);
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      try {
        this.masterGain.gain.cancelScheduledValues?.(now);
        this.masterGain.gain.setValueAtTime(0, now);
      } catch {
        this.masterGain.gain.setTargetAtTime(0, now, 0.001);
      }
    }
    if (this.ctx && this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
      void this.ctx
        .suspend()
        .then(() => this.publishDebugState())
        .catch(() => {
          // Ignore suspend rejections during page teardown
        });
    }
    this.publishDebugState({
      masterGain: 0,
      iceGain: 0,
      evGain: 0,
      evAvasGain: 0,
      active: false,
    });
  }

  public resumeFromBackground(): void {
    this.suspendedForBackground = false;
    if (!this.ctx || !this.started || !this.canResumeAudio()) {
      this.publishDebugState();
      return;
    }
    if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      void this.ctx
        .resume()
        .then(() => {
          if (this.masterGain && this.ctx && this.canResumeAudio()) {
            this.masterGain.gain.setTargetAtTime(TARGET_MASTER_GAIN, this.ctx.currentTime, 0.05);
          }
          this.publishDebugState();
        })
        .catch(() => {
          // Ignore resume rejections
        });
    } else if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(TARGET_MASTER_GAIN, this.ctx.currentTime, 0.05);
      this.publishDebugState();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public silence(instant = false): void {
    if (!this.ctx || !this.started) return;
    if (instant) {
      this.zeroAllContinuousGainsInstant();
    } else {
      const now = this.ctx.currentTime;
      this.iceGain?.gain.setTargetAtTime(0, now, 0.025);
      this.exhaustNoiseGain?.gain.setTargetAtTime(0, now, 0.025);
      this.scWhineGain?.gain.setTargetAtTime(0, now, 0.025);
      this.evGain?.gain.setTargetAtTime(0, now, 0.025);
      this.evAvasGain?.gain.setTargetAtTime(0, now, 0.025);
      this.turboGain?.gain.setTargetAtTime(0, now, 0.025);
      this.boostGain?.gain.setTargetAtTime(0, now, 0.025);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.025);
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.025);
      this.windGain?.gain.setTargetAtTime(0, now, 0.025);
    }
    this.publishDebugState({
      iceGain: 0,
      evGain: 0,
      evAvasGain: 0,
      active: false,
    });
  }

  private getPeriodicWaveForProfile(profile: EngineAcousticProfile): PeriodicWave | null {
    if (!this.ctx) return null;
    if (this.waveCache.has(profile.signatureId)) {
      return this.waveCache.get(profile.signatureId) ?? null;
    }
    const wave = createCombustionWave(this.ctx, profile.harmonics);
    this.waveCache.set(profile.signatureId, wave);
    return wave;
  }

  private applyOscillatorProfile(profile: EngineAcousticProfile): void {
    const wave = this.getPeriodicWaveForProfile(profile);
    const setWaveOrType = (osc: OscillatorNode | null, fallback: OscillatorType, useCustom: boolean) => {
      if (!osc) return;
      if (useCustom && wave && typeof osc.setPeriodicWave === 'function') {
        osc.setPeriodicWave(wave);
      } else {
        osc.type = fallback;
      }
    };
    setWaveOrType(this.iceMainOsc, profile.mainWave, true);
    setWaveOrType(this.iceDetuneOsc, profile.mainWave, true);
    setWaveOrType(this.iceSubOsc, profile.subWave, false);
    setWaveOrType(this.iceHarmOsc, profile.harmWave, false);
    if (this.iceShaper) {
      this.iceShaper.curve = makeSoftClipCurve(profile.clipDrive);
    }
  }

  private initGraph(ctx: AudioContext): void {
    this.started = true;
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -13;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 5.5;
    this.compressor.attack.value = 0.005;
    this.compressor.release.value = 0.12;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : TARGET_MASTER_GAIN;
    this.masterGain.connect(this.compressor);
    this.compressor.connect(ctx.destination);

    // Reusable 2-second white noise buffer
    const sampleRate = ctx.sampleRate;
    this.noiseBuffer = ctx.createBuffer(1, sampleRate * 2, sampleRate);
    const ch = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < ch.length; i++) {
      ch[i] = Math.random() * 2 - 1;
    }

    // 1. Multi-Oscillator ICE Engine + Warm Tube Saturation + Dual Exhaust Formants + Rhythmic Cam Lope
    this.iceMainOsc = ctx.createOscillator();
    this.iceMainOsc.type = 'sawtooth';
    this.iceMainOsc.frequency.value = 48;

    this.iceDetuneOsc = ctx.createOscillator();
    this.iceDetuneOsc.type = 'sawtooth';
    this.iceDetuneOsc.frequency.value = 48.2;

    this.iceSubOsc = ctx.createOscillator();
    this.iceSubOsc.type = 'triangle';
    this.iceSubOsc.frequency.value = 24;

    this.iceHarmOsc = ctx.createOscillator();
    this.iceHarmOsc.type = 'triangle';
    this.iceHarmOsc.frequency.value = 96;

    const detuneGain = ctx.createGain();
    detuneGain.gain.value = 0.52;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.78;
    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.28;

    this.iceShaper = ctx.createWaveShaper();
    this.iceShaper.curve = makeSoftClipCurve(13);
    this.iceShaper.oversample = '2x';

    // Dual Exhaust Formants: warm chest muffler body + singing header pipe formant
    this.iceBodyFormant = ctx.createBiquadFilter();
    this.iceBodyFormant.type = 'peaking';
    this.iceBodyFormant.frequency.value = 148;
    this.iceBodyFormant.Q.value = 1.8;
    this.iceBodyFormant.gain.value = 6.0;

    this.iceFormant = ctx.createBiquadFilter();
    this.iceFormant.type = 'peaking';
    this.iceFormant.frequency.value = 460;
    this.iceFormant.Q.value = 2.6;
    this.iceFormant.gain.value = 7.2;

    this.iceFilter = ctx.createBiquadFilter();
    this.iceFilter.type = 'lowpass';
    this.iceFilter.frequency.value = 340;
    this.iceFilter.Q.value = 1.4;

    // Warm muffler resonant chest thump (+6 dB cabinet low-end warmth)
    this.iceMufflerShelf = ctx.createBiquadFilter();
    this.iceMufflerShelf.type = 'lowshelf';
    this.iceMufflerShelf.frequency.value = 112;
    this.iceMufflerShelf.gain.value = 6.2;

    // Dedicated rhythmic combustion lope VCA (base 1.0, modulated ±22%..46% at idle/low RPM!)
    this.iceLopeGain = ctx.createGain();
    this.iceLopeGain.gain.value = 1.0;

    this.iceGain = ctx.createGain();
    this.iceGain.gain.value = 0;

    // Rhythmic 4-stroke combustion firing pulse LFO modulating BOTH amplitude (cam lope) AND lowpass cutoff (exhaust breathing)!
    this.icePulseOsc = ctx.createOscillator();
    this.icePulseOsc.type = 'sine';
    this.icePulseOsc.frequency.value = 10;
    this.icePulseGain = ctx.createGain();
    this.icePulseGain.gain.value = 0.28;
    this.iceFilterModGain = ctx.createGain();
    this.iceFilterModGain.gain.value = 160;
    this.icePulseOsc.connect(this.icePulseGain);
    this.icePulseGain.connect(this.iceLopeGain.gain);
    this.icePulseOsc.connect(this.iceFilterModGain);
    this.iceFilterModGain.connect(this.iceFilter.frequency);
    this.icePulseOsc.start();

    this.iceMainOsc.connect(this.iceShaper);
    this.iceDetuneOsc.connect(detuneGain);
    detuneGain.connect(this.iceShaper);
    this.iceSubOsc.connect(subGain);
    subGain.connect(this.iceShaper);
    this.iceHarmOsc.connect(harmGain);
    harmGain.connect(this.iceShaper);

    this.iceShaper.connect(this.iceBodyFormant);
    this.iceBodyFormant.connect(this.iceFormant);
    this.iceFormant.connect(this.iceFilter);
    this.iceFilter.connect(this.iceMufflerShelf);
    this.iceMufflerShelf.connect(this.iceLopeGain);
    this.iceLopeGain.connect(this.iceGain);
    this.iceGain.connect(this.masterGain);

    this.iceMainOsc.start();
    this.iceDetuneOsc.start();
    this.iceSubOsc.start();
    this.iceHarmOsc.start();

    // Exhaust mechanical rasp / intake air noise layered under ICE
    this.exhaustNoiseSrc = ctx.createBufferSource();
    this.exhaustNoiseSrc.buffer = this.noiseBuffer;
    this.exhaustNoiseSrc.loop = true;
    this.exhaustNoiseFilter = ctx.createBiquadFilter();
    this.exhaustNoiseFilter.type = 'bandpass';
    this.exhaustNoiseFilter.frequency.value = 360;
    this.exhaustNoiseFilter.Q.value = 1.9;
    this.exhaustNoiseGain = ctx.createGain();
    this.exhaustNoiseGain.gain.value = 0;
    this.exhaustNoiseSrc.connect(this.exhaustNoiseFilter);
    this.exhaustNoiseFilter.connect(this.exhaustNoiseGain);
    this.exhaustNoiseGain.connect(this.masterGain);
    this.exhaustNoiseSrc.start();

    // Supercharger belt whine
    this.scWhineOsc = ctx.createOscillator();
    this.scWhineOsc.type = 'triangle';
    this.scWhineOsc.frequency.value = 1200;
    this.scWhineGain = ctx.createGain();
    this.scWhineGain.gain.value = 0;
    this.scWhineOsc.connect(this.scWhineGain);
    this.scWhineGain.connect(this.masterGain);
    this.scWhineOsc.start();

    // 2. EV Powertrain Dual-Inverter + Futuristic Sub-Chord + AVAS Low-Speed Pedestrian Sound
    this.evWhineOsc = ctx.createOscillator();
    this.evWhineOsc.type = 'sine';
    this.evWhineOsc.frequency.value = 240;

    this.evHarmOsc = ctx.createOscillator();
    this.evHarmOsc.type = 'triangle';
    this.evHarmOsc.frequency.value = 480;

    this.evSubOsc = ctx.createOscillator();
    this.evSubOsc.type = 'sine';
    this.evSubOsc.frequency.value = 95;

    const evHarmMix = ctx.createGain();
    evHarmMix.gain.value = 0.28;
    this.evSubGain = ctx.createGain();
    this.evSubGain.gain.value = 0.42;

    this.evGain = ctx.createGain();
    this.evGain.gain.value = 0;

    this.evWhineOsc.connect(this.evGain);
    this.evHarmOsc.connect(evHarmMix);
    evHarmMix.connect(this.evGain);
    this.evSubOsc.connect(this.evSubGain);
    this.evSubGain.connect(this.evGain);
    this.evGain.connect(this.masterGain);

    this.evWhineOsc.start();
    this.evHarmOsc.start();
    this.evSubOsc.start();

    this.evAvasOsc = ctx.createOscillator();
    this.evAvasOsc.type = 'sine';
    this.evAvasOsc.frequency.value = 185;
    this.evAvasGain = ctx.createGain();
    this.evAvasGain.gain.value = 0;
    this.evAvasOsc.connect(this.evAvasGain);
    this.evAvasGain.connect(this.masterGain);
    this.evAvasOsc.start();

    // 3. Turbo Spool Whistle
    this.turboOsc = ctx.createOscillator();
    this.turboOsc.type = 'sine';
    this.turboOsc.frequency.value = 1600;
    this.turboGain = ctx.createGain();
    this.turboGain.gain.value = 0;
    this.turboOsc.connect(this.turboGain);
    this.turboGain.connect(this.masterGain);
    this.turboOsc.start();

    // 4. NOS / EV Boost Continuous Jet Roar
    this.boostNoiseSrc = ctx.createBufferSource();
    this.boostNoiseSrc.buffer = this.noiseBuffer;
    this.boostNoiseSrc.loop = true;
    this.boostFilter = ctx.createBiquadFilter();
    this.boostFilter.type = 'bandpass';
    this.boostFilter.frequency.value = 950;
    this.boostFilter.Q.value = 1.6;
    this.boostGain = ctx.createGain();
    this.boostGain.gain.value = 0;
    this.boostNoiseSrc.connect(this.boostFilter);
    this.boostFilter.connect(this.boostGain);
    this.boostGain.connect(this.masterGain);
    this.boostNoiseSrc.start();

    // 5. Tire Screech Continuous Filtered Noise
    this.screechSrc = ctx.createBufferSource();
    this.screechSrc.buffer = this.noiseBuffer;
    this.screechSrc.loop = true;
    this.screechFilter = ctx.createBiquadFilter();
    this.screechFilter.type = 'bandpass';
    this.screechFilter.frequency.value = 2400;
    this.screechFilter.Q.value = 6.5;
    this.screechGain = ctx.createGain();
    this.screechGain.gain.value = 0;
    this.screechSrc.connect(this.screechFilter);
    this.screechFilter.connect(this.screechGain);
    this.screechGain.connect(this.masterGain);
    this.screechSrc.start();

    // 6. Police Siren
    this.sirenOsc = ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.value = 680;
    this.sirenGain = ctx.createGain();
    this.sirenGain.gain.value = 0;
    this.sirenOsc.connect(this.sirenGain);
    this.sirenGain.connect(this.masterGain);
    this.sirenOsc.start();

    // 7. Aerodynamic High-Speed Wind Rush & Road Tire Hum
    this.windNoiseSrc = ctx.createBufferSource();
    this.windNoiseSrc.buffer = this.noiseBuffer;
    this.windNoiseSrc.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 340;
    this.windFilter.Q.value = 0.85;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.windNoiseSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    this.windNoiseSrc.start();
  }

  public updateVehicle(t: VehicleAudioTelemetry, dt: number): void {
    if (!this.ctx || !this.started) {
      this.publishDebugState({
        lastSpeedKmH: t.speedKmH,
        lastRpm: t.rpm,
        active: false,
      });
      return;
    }
    if (this.muted || this.paused || this.suspendedForBackground || this.isDocumentHidden()) {
      this.publishDebugState({
        masterGain: 0,
        iceGain: 0,
        evGain: 0,
        evAvasGain: 0,
        lastSpeedKmH: t.speedKmH,
        lastRpm: t.rpm,
        active: false,
      });
      return;
    }
    if (this.ctx.state !== 'running') {
      if (this.ctx.state === 'suspended' && this.canResumeAudio()) {
        void this.ctx.resume().then(() => this.publishDebugState()).catch(() => {});
      }
      this.publishDebugState({
        lastSpeedKmH: t.speedKmH,
        lastRpm: t.rpm,
        active: false,
      });
      return;
    }
    const now = this.ctx.currentTime;
    const absThrottle = Math.abs(t.throttle);

    // 2-Step / Redline ignition-cut stutter modulation (computed ahead for level accuracy)
    const onLimiter = !t.isEv && Boolean(t.isRevving) && t.rpm >= t.redlineRpm * 0.84;
    this.limiterPhase += dt * 36;
    const limiterGate = onLimiter && Math.sin(this.limiterPhase) < -0.25 ? 0.25 : 1.0;

    const levels = computeVehicleAudioLevels(t, this.muted, limiterGate);

    // Police siren modulation
    if (this.sirenOsc && this.sirenGain) {
      if (t.wantedLevel >= 1) {
        this.sirenPhase += dt * (t.wantedLevel >= 3 ? 4.4 : 2.6);
        const wail = 640 + Math.sin(this.sirenPhase) * 240;
        this.sirenOsc.frequency.setTargetAtTime(wail, now, 0.04);
        this.sirenGain.gain.setTargetAtTime(levels.sirenVol, now, 0.08);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, now, 0.12);
      }
    }

    if (!levels.active) {
      this.iceGain?.gain.setTargetAtTime(0, now, 0.08);
      this.exhaustNoiseGain?.gain.setTargetAtTime(0, now, 0.08);
      this.scWhineGain?.gain.setTargetAtTime(0, now, 0.06);
      this.evGain?.gain.setTargetAtTime(0, now, 0.08);
      this.evAvasGain?.gain.setTargetAtTime(0, now, 0.08);
      this.turboGain?.gain.setTargetAtTime(0, now, 0.06);
      this.boostGain?.gain.setTargetAtTime(0, now, 0.06);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.06);
      this.windGain?.gain.setTargetAtTime(0, now, 0.08);
      this.publishDebugState({
        masterGain: levels.masterVol,
        iceGain: 0,
        evGain: 0,
        evAvasGain: 0,
        lastSpeedKmH: t.speedKmH,
        lastRpm: t.rpm,
        active: false,
      });
      return;
    }

    const rpmNorm = levels.rpmNorm;

    if (t.isEv) {
      // Silence ICE completely on EVs
      this.iceGain?.gain.setTargetAtTime(0, now, 0.05);
      this.exhaustNoiseGain?.gain.setTargetAtTime(0, now, 0.05);
      this.scWhineGain?.gain.setTargetAtTime(0, now, 0.05);
      this.turboGain?.gain.setTargetAtTime(0, now, 0.05);

      const absKmh = Math.abs(t.speedKmH);
      const speedNorm = Math.min(1.2, absKmh / 240);
      const powerAbs = Math.min(1.2, Math.abs(t.evPowerKw) / 550);
      const isRegen = t.evPowerKw < -8;
      const evProfile: EvSoundProfile = t.evSoundProfile ?? 'taycan_sport';

      // Pedestrian AVAS futuristic low-speed hum (1..34 km/h)
      if (levels.evAvasVol > 0) {
        const avasBase = evProfile === 'cyber_bass' ? 128 : evProfile === 'rimac_turbine' ? 225 : 168;
        this.evAvasOsc?.frequency.setTargetAtTime(avasBase + absKmh * 5.2, now, 0.05);
        this.evAvasGain?.gain.setTargetAtTime(levels.evAvasVol, now, 0.06);
      } else {
        this.evAvasGain?.gain.setTargetAtTime(0, now, 0.08);
      }

      // 4 Distinct EV Acoustic Profiles: Taycan Sport, Rimac Turbine, Cyber Bass, Stealth Silent
      let baseHz = 195 + speedNorm * 1180 + powerAbs * 340 + (t.evBoostActive ? 420 : 0);
      let harmMult = isRegen ? 1.49 : 2.01;
      let subHz = 72 + speedNorm * 185 + powerAbs * 90;
      let subMix = 0.44;
      if (evProfile === 'rimac_turbine') {
        baseHz = 310 + speedNorm * 1720 + powerAbs * 460 + (t.evBoostActive ? 540 : 0);
        harmMult = isRegen ? 1.33 : 1.5;
        subHz = 120 + speedNorm * 280;
        subMix = 0.24;
      } else if (evProfile === 'cyber_bass') {
        baseHz = 140 + speedNorm * 820 + powerAbs * 260 + (t.evBoostActive ? 320 : 0);
        harmMult = isRegen ? 1.25 : 1.5;
        subHz = 56 + speedNorm * 135 + powerAbs * 72;
        subMix = 0.72;
      } else if (evProfile === 'stealth_silent') {
        baseHz = 240 + speedNorm * 920 + powerAbs * 220;
        harmMult = 2.0;
        subHz = 85 + speedNorm * 120;
        subMix = 0.14;
      }

      this.evWhineOsc?.frequency.setTargetAtTime(baseHz, now, 0.04);
      this.evHarmOsc?.frequency.setTargetAtTime(baseHz * harmMult, now, 0.04);
      this.evSubOsc?.frequency.setTargetAtTime(subHz, now, 0.04);
      this.evSubGain?.gain.setTargetAtTime(subMix, now, 0.05);
      this.evGain?.gain.setTargetAtTime(levels.evVol, now, 0.04);

      if (t.evBoostActive) {
        this.boostFilter?.frequency.setTargetAtTime(1650 + speedNorm * 1200, now, 0.05);
        this.boostGain?.gain.setTargetAtTime(levels.boostVol, now, 0.04);
      } else {
        this.boostGain?.gain.setTargetAtTime(0, now, 0.08);
      }
    } else {
      // Silence EV nodes on ICE cars
      this.evGain?.gain.setTargetAtTime(0, now, 0.05);
      this.evAvasGain?.gain.setTargetAtTime(0, now, 0.05);

      const profile = resolveEngineAcousticProfile(t.engineSwap, t.modelId, t.bodyStyle);
      if (this.activeSignatureId !== profile.signatureId) {
        this.activeSignatureId = profile.signatureId;
        this.applyOscillatorProfile(profile);
      }

      const nowMsGear = performance.now();
      const exhaustTune = t.exhaustTune ?? 'street';
      const camStage = Math.max(0, Math.min(3, t.camStage ?? 0));
      if (typeof t.gear === 'number' && t.gear !== this.prevGear) {
        if (t.gear > this.prevGear && this.prevGear >= 1 && t.rpm > 2600 && absThrottle > 0.25) {
          this.shiftCutUntilMs = nowMsGear + 72; // Crisp upshift ignition-cut burble
          if (t.rpm > t.redlineRpm * 0.52) this.playBackfirePop();
        } else if (t.gear < this.prevGear && t.gear >= 1 && t.speedKmH > 25) {
          // Crisp downshift rev-match exhaust bark!
          this.playRevMatchBlip(profile);
        }
        this.prevGear = t.gear;
      }
      const shiftGate = nowMsGear < this.shiftCutUntilMs ? 0.28 : 1.0;

      // Authentic 4-stroke firing frequency: (RPM / 60) * (cyl / 2)
      const fundamental = Math.max(24, (t.rpm / 60) * (profile.cyl / 2) * 0.72);
      const vtecKick = profile.vtecRpm && t.rpm > profile.vtecRpm ? 1.16 : 1.0;

      this.iceMainOsc?.frequency.setTargetAtTime(fundamental * vtecKick, now, 0.026);
      this.iceDetuneOsc?.frequency.setTargetAtTime(fundamental * profile.detuneRatio * vtecKick, now, 0.026);
      this.iceSubOsc?.frequency.setTargetAtTime(fundamental * profile.subRatio, now, 0.026);
      this.iceHarmOsc?.frequency.setTargetAtTime(fundamental * profile.harmRatio * vtecKick, now, 0.026);

      // Authentic rhythmic combustion cadence & cam lope ("เสียงเป็นจังหวะ")
      // Modulates BOTH VCA gain and lowpass filter cutoff so idle & low-mid RPM breathe/throb rhythmically
      // and open seamlessly into a silky singing crescendo at high RPM!
      const pulseHz = Math.max(5.5, Math.min(44, (t.rpm / 60) * profile.lopeOrder));
      this.icePulseOsc?.frequency.setTargetAtTime(pulseHz, now, 0.035);
      const camLopeBonus = camStage * 0.065 + (exhaustTune === 'antilag' ? 0.06 : exhaustTune === 'straight' ? 0.04 : 0);
      const idleToMidEnvelope = Math.max(0.18, 1 - Math.min(0.82, rpmNorm * 1.15));
      const lopeAmpDepth = Math.min(0.48, (profile.lopeDepth + camLopeBonus) * idleToMidEnvelope) * shiftGate;
      this.icePulseGain?.gain.setTargetAtTime(lopeAmpDepth, now, 0.035);

      const filterBreathHz = (130 + absThrottle * 140 + camStage * 45) * idleToMidEnvelope;
      this.iceFilterModGain?.gain.setTargetAtTime(filterBreathHz, now, 0.035);

      // Dual Exhaust Formants (chest resonance + header musical sing)
      this.iceBodyFormant?.frequency.setTargetAtTime(
        profile.bodyFormantHz * (0.88 + rpmNorm * 0.35),
        now,
        0.04
      );
      this.iceFormant?.frequency.setTargetAtTime(
        Math.min(2400, profile.formantHz * (0.76 + rpmNorm * 0.68)),
        now,
        0.04
      );
      if (this.iceFormant) this.iceFormant.Q.value = Math.min(3.4, profile.formantQ);

      // Warm musical lowpass opens smoothly with throttle & RPM (straight/antilag opens brighter)
      const exhaustBrightness = exhaustTune === 'antilag' ? 1.2 : exhaustTune === 'straight' ? 1.14 : 1.0;
      const cutoff =
        (210 + rpmNorm * 1550 + absThrottle * 840 + (t.nosActive ? 720 : 0) + (t.isRevving ? 420 : 0)) *
        profile.timbreCutoff *
        exhaustBrightness;
      this.iceFilter?.frequency.setTargetAtTime(Math.min(4600, cutoff), now, 0.03);
      this.iceGain?.gain.setTargetAtTime(levels.iceVol * shiftGate, now, 0.02);

      // Mechanical exhaust airflow / intake rasp
      this.exhaustNoiseFilter?.frequency.setTargetAtTime(220 + rpmNorm * 1180, now, 0.045);
      const raspVol = (0.014 + rpmNorm * 0.052 + absThrottle * 0.042) * profile.gritGain * limiterGate * shiftGate;
      this.exhaustNoiseGain?.gain.setTargetAtTime(raspVol, now, 0.035);

      // Supercharger belt whine (Hellcat / V8 Supercharged)
      if (profile.superchargerWhine) {
        this.scWhineOsc?.frequency.setTargetAtTime(920 + rpmNorm * 3400, now, 0.04);
        this.scWhineGain?.gain.setTargetAtTime(0.018 + rpmNorm * 0.06 + absThrottle * 0.048, now, 0.04);
      } else {
        this.scWhineGain?.gain.setTargetAtTime(0, now, 0.08);
      }

      // Turbo Spool Whistle
      const boostNorm = Math.max(0, Math.min(1.3, t.boostPsi / 24));
      if (boostNorm > 0.08) {
        this.turboOsc?.frequency.setTargetAtTime(1350 + boostNorm * 4400, now, 0.06);
        this.turboGain?.gain.setTargetAtTime(boostNorm * 0.082, now, 0.05);
      } else {
        this.turboGain?.gain.setTargetAtTime(0, now, 0.08);
      }

      // Blow-Off Valve (BOV) flutter when lifting off high boost
      const nowMs = performance.now();
      if (this.prevBoostPsi > 10 && t.throttle < 0.15 && this.prevThrottle > 0.45 && nowMs - this.lastBovMs > 480) {
        this.lastBovMs = nowMs;
        this.playBovFlutter(Math.min(1, this.prevBoostPsi / 22));
      }

      // Rhythmic overrun exhaust burble/crackle on throttle lift-off!
      if (
        t.rpm > t.redlineRpm * 0.42 &&
        t.throttle < 0.08 &&
        this.prevThrottle > 0.42 &&
        nowMs - this.lastBurbleMs > 620
      ) {
        this.lastBurbleMs = nowMs;
        const burbleCount = exhaustTune === 'antilag' ? 5 : exhaustTune === 'straight' ? 4 : 3;
        const burbleIntensity = exhaustTune === 'antilag' ? 0.95 : exhaustTune === 'straight' ? 0.78 : 0.48;
        this.playDecelBurble(burbleCount, burbleIntensity);
      }

      // 2-step stationary rev-limiter backfire pops
      const shouldPop = t.isBackfiring && nowMs - this.lastBackfireMs > 165;
      if (shouldPop) {
        this.lastBackfireMs = nowMs;
        this.playBackfirePop();
      }

      // NOS Boost Jet Roar
      if (t.nosActive) {
        this.boostFilter?.frequency.setTargetAtTime(880 + rpmNorm * 1400, now, 0.04);
        this.boostGain?.gain.setTargetAtTime(levels.boostVol, now, 0.03);
      } else {
        this.boostGain?.gain.setTargetAtTime(0, now, 0.08);
      }
    }

    const boostNow = t.nosActive || t.evBoostActive;
    if (boostNow && !this.prevNosActive) {
      this.playBoostEngage(t.isEv);
    }
    this.prevNosActive = boostNow;
    this.prevBoostPsi = t.boostPsi;
    this.prevThrottle = t.throttle;

    // Tire Screech (drift / burnout)
    const slip = t.isBurnout ? 0.95 : Math.max(0, t.wheelSlipRatio - 0.24) * 1.3;
    if (levels.screechVol > 0) {
      this.screechFilter?.frequency.setTargetAtTime(1950 + slip * 1100, now, 0.05);
      this.screechGain?.gain.setTargetAtTime(levels.screechVol, now, 0.04);
    } else {
      this.screechGain?.gain.setTargetAtTime(0, now, 0.08);
    }

    // High-speed aerodynamic wind rush & road-surface air turbulence (>45 km/h)
    if (this.windFilter && this.windGain) {
      const absKmh = Math.abs(t.speedKmH);
      const windNorm = Math.max(0, Math.min(1.2, (absKmh - 42) / 210));
      const windVol = t.inVehicle && windNorm > 0.01 ? windNorm * windNorm * 0.14 : 0;
      this.windFilter.frequency.setTargetAtTime(240 + windNorm * 980, now, 0.08);
      this.windGain.gain.setTargetAtTime(windVol, now, 0.08);
    }

    this.publishDebugState({
      masterGain: levels.masterVol,
      iceGain: levels.iceVol,
      evGain: levels.evVol,
      evAvasGain: levels.evAvasVol,
      lastSpeedKmH: t.speedKmH,
      lastRpm: t.rpm,
      active: true,
    });
  }

  /**
   * Rhythmic multi-pulse exhaust overrun burble ("ปุ๊บ-ปุ๊บ-ปุ๊บ") when lifting off throttle!
   */
  public playDecelBurble(pulses = 3, intensity = 0.65): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const count = Math.max(2, Math.min(6, pulses));
    for (let i = 0; i < count; i++) {
      const offset = i * 0.068 + (i % 2 === 1 ? 0.014 : 0);
      const start = now + offset;
      const decay = 1 - i * (0.14 / count);

      const thump = this.ctx.createOscillator();
      const tGain = this.ctx.createGain();
      thump.type = 'triangle';
      thump.frequency.setValueAtTime(132 - i * 11, start);
      thump.frequency.exponentialRampToValueAtTime(46, start + 0.062);
      tGain.gain.setValueAtTime(0.001, start);
      tGain.gain.linearRampToValueAtTime(0.22 * intensity * decay, start + 0.008);
      tGain.gain.exponentialRampToValueAtTime(0.001, start + 0.068);
      thump.connect(tGain);
      tGain.connect(this.masterGain);
      thump.start(start);
      thump.stop(start + 0.075);

      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(440 - i * 35, start);
      bp.Q.value = 1.9;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.18 * intensity * decay, start);
      nGain.gain.exponentialRampToValueAtTime(0.001, start + 0.055);
      src.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.masterGain);
      src.start(start);
      src.stop(start + 0.062);
    }
  }

  /**
   * Crisp motorsport downshift rev-match exhaust bark!
   */
  public playRevMatchBlip(profile: EngineAcousticProfile): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const wave = this.getPeriodicWaveForProfile(profile);
    if (wave && typeof osc.setPeriodicWave === 'function') {
      osc.setPeriodicWave(wave);
    } else {
      osc.type = 'sawtooth';
    }
    const baseHz = Math.max(95, (profile.cyl / 2) * 34);
    osc.frequency.setValueAtTime(baseHz, now);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 1.72, now + 0.075);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 1.18, now + 0.19);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1650, now);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.21);

    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  /**
   * Live Garage Audition: plays a realistic 1.9-second rev preview (rhythmic idle -> twin blips -> soaring crescendo -> overrun burble for ICE,
   * or signature torque launch sweep for EV) so players can hear their engine/exhaust/EV sound right inside the Garage!
   */
  public playRevPreview(opts: RevPreviewOptions): boolean {
    if (this.muted || this.isDocumentHidden()) return false;
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted || this.isDocumentHidden()) return false;
    if (this.ctx.state === 'suspended' && !this.suspendedForBackground) {
      void this.ctx.resume().catch(() => {});
    }
    const ctx = this.ctx;
    const now = ctx.currentTime + 0.02;

    if (opts.isEv) {
      const evProfile: EvSoundProfile = opts.evSoundProfile ?? 'taycan_sport';
      const main = ctx.createOscillator();
      const harm = ctx.createOscillator();
      const sub = ctx.createOscillator();
      main.type = 'sine';
      harm.type = 'triangle';
      sub.type = 'sine';

      const startHz = evProfile === 'rimac_turbine' ? 280 : evProfile === 'cyber_bass' ? 120 : 185;
      const peakHz = evProfile === 'rimac_turbine' ? 1950 : evProfile === 'cyber_bass' ? 880 : 1280;
      const harmRatio = evProfile === 'rimac_turbine' ? 1.5 : evProfile === 'cyber_bass' ? 1.5 : 2.0;

      main.frequency.setValueAtTime(startHz, now);
      main.frequency.exponentialRampToValueAtTime(peakHz, now + 0.88);
      main.frequency.exponentialRampToValueAtTime(startHz * 1.15, now + 1.55);

      harm.frequency.setValueAtTime(startHz * harmRatio, now);
      harm.frequency.exponentialRampToValueAtTime(peakHz * harmRatio, now + 0.88);
      harm.frequency.exponentialRampToValueAtTime(startHz * 1.49, now + 1.55);

      sub.frequency.setValueAtTime(64, now);
      sub.frequency.exponentialRampToValueAtTime(evProfile === 'cyber_bass' ? 210 : 165, now + 0.88);
      sub.frequency.exponentialRampToValueAtTime(72, now + 1.55);

      const harmG = ctx.createGain();
      harmG.gain.value = 0.28;
      const subG = ctx.createGain();
      subG.gain.value = evProfile === 'cyber_bass' ? 0.68 : evProfile === 'stealth_silent' ? 0.14 : 0.42;

      const env = ctx.createGain();
      const peakGain = evProfile === 'stealth_silent' ? 0.15 : 0.3;
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(peakGain, now + 0.16);
      env.gain.setValueAtTime(peakGain, now + 0.92);
      env.gain.exponentialRampToValueAtTime(0.001, now + 1.62);

      main.connect(env);
      harm.connect(harmG);
      harmG.connect(env);
      sub.connect(subG);
      subG.connect(env);
      env.connect(this.masterGain);

      main.start(now);
      harm.start(now);
      sub.start(now);
      main.stop(now + 1.66);
      harm.stop(now + 1.66);
      sub.stop(now + 1.66);
      return true;
    }

    const profile = resolveEngineAcousticProfile(opts.engineSwap, opts.modelId, opts.bodyStyle);
    const redline = Math.max(6200, opts.redlineRpm ?? 8200);
    const rpmToHz = (rpm: number) => Math.max(24, (rpm / 60) * (profile.cyl / 2) * 0.72);
    const wave = this.getPeriodicWaveForProfile(profile);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const sub = ctx.createOscillator();
    if (wave && typeof osc1.setPeriodicWave === 'function') {
      osc1.setPeriodicWave(wave);
      osc2.setPeriodicWave(wave);
    } else {
      osc1.type = profile.mainWave;
      osc2.type = profile.mainWave;
    }
    sub.type = 'triangle';

    const idleHz = rpmToHz(920);
    const midHz = rpmToHz(redline * 0.62);
    const peakHz = rpmToHz(redline * 0.94);

    // Musical 2-stage rev curve: rhythmic idle chop -> crisp first blip -> soaring full-redline sing -> smooth overrun!
    const scheduleCurve = (osc: OscillatorNode, mult: number) => {
      osc.frequency.setValueAtTime(idleHz * mult, now);
      osc.frequency.setValueAtTime(idleHz * mult, now + 0.22);
      osc.frequency.exponentialRampToValueAtTime(midHz * mult, now + 0.48);
      osc.frequency.exponentialRampToValueAtTime(rpmToHz(2100) * mult, now + 0.76);
      osc.frequency.exponentialRampToValueAtTime(peakHz * mult, now + 1.24);
      osc.frequency.exponentialRampToValueAtTime(idleHz * 1.15 * mult, now + 1.82);
    };
    scheduleCurve(osc1, 1.0);
    scheduleCurve(osc2, profile.detuneRatio);
    scheduleCurve(sub, profile.subRatio);

    const g2 = ctx.createGain();
    g2.gain.value = 0.52;
    const gSub = ctx.createGain();
    gSub.gain.value = 0.72;

    const shaper = ctx.createWaveShaper();
    shaper.curve = makeSoftClipCurve(profile.clipDrive);

    const bodyF = ctx.createBiquadFilter();
    bodyF.type = 'peaking';
    bodyF.frequency.value = profile.bodyFormantHz;
    bodyF.Q.value = 1.8;
    bodyF.gain.value = 6.0;

    const headerF = ctx.createBiquadFilter();
    headerF.type = 'peaking';
    headerF.frequency.setValueAtTime(profile.formantHz * 0.85, now);
    headerF.frequency.exponentialRampToValueAtTime(profile.formantHz * 1.45, now + 1.24);
    headerF.Q.value = Math.min(3.2, profile.formantQ);
    headerF.gain.value = 7.2;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340 * profile.timbreCutoff, now);
    lp.frequency.exponentialRampToValueAtTime(1650 * profile.timbreCutoff, now + 0.48);
    lp.frequency.exponentialRampToValueAtTime(620 * profile.timbreCutoff, now + 0.76);
    lp.frequency.exponentialRampToValueAtTime(Math.min(4400, 2650 * profile.timbreCutoff), now + 1.24);
    lp.frequency.exponentialRampToValueAtTime(380 * profile.timbreCutoff, now + 1.82);

    // Rhythmic lope VCA during preview idle & decel
    const lopeVca = ctx.createGain();
    lopeVca.gain.value = 1.0;
    const lopeOsc = ctx.createOscillator();
    lopeOsc.type = 'sine';
    lopeOsc.frequency.setValueAtTime(Math.max(6, (920 / 60) * profile.lopeOrder), now);
    lopeOsc.frequency.linearRampToValueAtTime(28, now + 1.24);
    lopeOsc.frequency.linearRampToValueAtTime(10, now + 1.82);
    const lopeDepth = ctx.createGain();
    const camBonus = (opts.camStage ?? 0) * 0.06;
    lopeDepth.gain.setValueAtTime(Math.min(0.46, profile.lopeDepth + camBonus), now);
    lopeDepth.gain.linearRampToValueAtTime(0.12, now + 1.24);
    lopeDepth.gain.linearRampToValueAtTime(Math.min(0.42, profile.lopeDepth + camBonus), now + 1.75);
    lopeOsc.connect(lopeDepth);
    lopeDepth.connect(lopeVca.gain);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.24, now + 0.06);
    env.gain.linearRampToValueAtTime(0.32, now + 0.48);
    env.gain.linearRampToValueAtTime(0.26, now + 0.76);
    env.gain.linearRampToValueAtTime(0.38, now + 1.24);
    env.gain.exponentialRampToValueAtTime(0.001, now + 1.9);

    osc1.connect(shaper);
    osc2.connect(g2);
    g2.connect(shaper);
    sub.connect(gSub);
    gSub.connect(shaper);
    shaper.connect(bodyF);
    bodyF.connect(headerF);
    headerF.connect(lp);
    lp.connect(lopeVca);
    lopeVca.connect(env);
    env.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    sub.start(now);
    lopeOsc.start(now);
    osc1.stop(now + 1.94);
    osc2.stop(now + 1.94);
    sub.stop(now + 1.94);
    lopeOsc.stop(now + 1.94);

    // Schedule rhythmic exhaust overrun crackle right as RPM falls off redline (t = +1.34s)!
    const exhaustTune = opts.exhaustTune ?? 'street';
    const burbleCount = exhaustTune === 'antilag' ? 5 : exhaustTune === 'straight' ? 4 : 3;
    const burbleIntensity = exhaustTune === 'antilag' ? 0.92 : exhaustTune === 'straight' ? 0.72 : 0.44;
    if (this.noiseBuffer) {
      for (let i = 0; i < burbleCount; i++) {
        const bStart = now + 1.34 + i * 0.072;
        const thump = ctx.createOscillator();
        const tg = ctx.createGain();
        thump.type = 'triangle';
        thump.frequency.setValueAtTime(135 - i * 10, bStart);
        thump.frequency.exponentialRampToValueAtTime(48, bStart + 0.06);
        tg.gain.setValueAtTime(0.2 * burbleIntensity * (1 - i * 0.12), bStart);
        tg.gain.exponentialRampToValueAtTime(0.001, bStart + 0.065);
        thump.connect(tg);
        tg.connect(this.masterGain);
        thump.start(bStart);
        thump.stop(bStart + 0.07);
      }
    }
    return true;
  }

  public playBoostEngage(isEv: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isEv ? 'sine' : 'sawtooth';
    osc.frequency.setValueAtTime(isEv ? 320 : 120, now);
    osc.frequency.exponentialRampToValueAtTime(isEv ? 1680 : 480, now + 0.28);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playBovFlutter(intensity = 0.8): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const start = now + i * 0.068;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(4200 - i * 650, start);
      filter.Q.value = 4.2;
      const gain = this.ctx.createGain();
      const peak = 0.22 * intensity * (1 - i * 0.26);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.06);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(start);
      src.stop(start + 0.07);
    }
  }

  public playBackfirePop(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Punchy low-mid combustion thump + exhaust crackle burst
    const thump = this.ctx.createOscillator();
    const tGain = this.ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(145, now);
    thump.frequency.exponentialRampToValueAtTime(48, now + 0.085);
    tGain.gain.setValueAtTime(0.32, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    thump.connect(tGain);
    tGain.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.1);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.Q.value = 1.4;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.1);
  }

  public playCrash(intensity = 0.7): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0.2, Math.min(1.2, intensity));

    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(115, now);
    thud.frequency.exponentialRampToValueAtTime(28, now + 0.26);
    thudGain.gain.setValueAtTime(0.65 * clamped, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.36);

    const crunch = this.ctx.createBufferSource();
    crunch.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1100, now);
    const crunchGain = this.ctx.createGain();
    crunchGain.gain.setValueAtTime(0.42 * clamped, now);
    crunchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    crunch.connect(hp);
    hp.connect(crunchGain);
    crunchGain.connect(this.masterGain);
    crunch.start(now);
    crunch.stop(now + 0.48);
  }

  public playPropKnockdown(): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.22);
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playWaterSplash(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(900, now);
    bp.frequency.exponentialRampToValueAtTime(280, now + 0.55);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.62);
  }

  public playHorn(): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    for (const freq of [392, 493.88]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.34);
    }
  }

  public playShiftClunk(isReverse = false): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Primary mechanical dog-ring / synchro thump
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isReverse ? 185 : 290, now);
    osc.frequency.exponentialRampToValueAtTime(isReverse ? 62 : 78, now + 0.07);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);

    // Secondary crisp metallic gate click + brief turbo flutter chirp
    const click = this.ctx.createOscillator();
    const cGain = this.ctx.createGain();
    click.type = 'sawtooth';
    click.frequency.setValueAtTime(isReverse ? 540 : 1280, now + 0.012);
    click.frequency.exponentialRampToValueAtTime(isReverse ? 240 : 420, now + 0.055);
    cGain.gain.setValueAtTime(0.055, now + 0.012);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    click.connect(cGain);
    cGain.connect(this.masterGain);
    click.start(now + 0.012);
    click.stop(now + 0.07);
  }

  public dispose(): void {
    this.unbindLifecycleListeners();
    try {
      this.zeroAllContinuousGainsInstant();
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues?.(now);
        this.masterGain.gain.setValueAtTime(0, now);
      }
      this.iceMainOsc?.stop();
      this.iceDetuneOsc?.stop();
      this.iceSubOsc?.stop();
      this.iceHarmOsc?.stop();
      this.icePulseOsc?.stop();
      this.exhaustNoiseSrc?.stop();
      this.scWhineOsc?.stop();
      this.evWhineOsc?.stop();
      this.evHarmOsc?.stop();
      this.evSubOsc?.stop();
      this.evAvasOsc?.stop();
      this.turboOsc?.stop();
      this.boostNoiseSrc?.stop();
      this.screechSrc?.stop();
      this.sirenOsc?.stop();
      this.windNoiseSrc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore teardown errors
    }
    this.ctx = null;
    this.started = false;
    this.suspendedForBackground = false;
    this.waveCache.clear();
  }
}

export const worldAudio = new WorldAudioEngine();
