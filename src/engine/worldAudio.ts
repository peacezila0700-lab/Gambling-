import { EngineSwapId } from '../types/game';

export interface VehicleAudioTelemetry {
  inVehicle: boolean;
  engineOn: boolean;
  isEv: boolean;
  engineSwap: EngineSwapId;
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
    let evAvasVol = 0;
    if (absKmh >= 1 && absKmh <= 34) {
      const avasFade = absKmh < 24 ? 1 : (34 - absKmh) / 10;
      evAvasVol = 0.065 * avasFade;
    }
    const evVol =
      absKmh < 1.5 && powerAbs < 0.05
        ? 0.032
        : Math.min(0.28, 0.045 + speedNorm * 0.11 + powerAbs * 0.11 + (t.evBoostActive ? 0.08 : 0));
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

  const iceVol =
    Math.min(0.38, 0.11 + rpmNorm * 0.15 + absThrottle * 0.11 + (t.nosActive ? 0.06 : 0)) *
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

interface EngineAcousticProfile {
  cyl: number;
  mainWave: OscillatorType;
  subWave: OscillatorType;
  harmWave: OscillatorType;
  subRatio: number;
  harmRatio: number;
  detuneRatio: number;
  formantHz: number;
  formantQ: number;
  timbreCutoff: number;
  gritGain: number;
  superchargerWhine: boolean;
  vtecRpm?: number;
}

function getEngineAcousticProfile(swap: EngineSwapId): EngineAcousticProfile {
  switch (swap) {
    case 'k20_vtec':
      return {
        cyl: 4,
        mainWave: 'sawtooth',
        subWave: 'triangle',
        harmWave: 'sawtooth',
        subRatio: 0.5,
        harmRatio: 2.0,
        detuneRatio: 1.006,
        formantHz: 560,
        formantQ: 3.1,
        timbreCutoff: 1.38,
        gritGain: 0.22,
        superchargerWhine: false,
        vtecRpm: 5800,
      };
    case 'ej25_boxer':
      // Classic Subaru unequal-length header flat-4 Boxer rumble (strong 0.5x + 1.5x pulse!)
      return {
        cyl: 4,
        mainWave: 'sawtooth',
        subWave: 'sawtooth',
        harmWave: 'triangle',
        subRatio: 0.48,
        harmRatio: 1.5,
        detuneRatio: 0.968,
        formantHz: 260,
        formantQ: 3.8,
        timbreCutoff: 0.84,
        gritGain: 0.34,
        superchargerWhine: false,
      };
    case 'rotary_13b':
      // RX-7 13B Twin-Rotor brap & silky high-RPM shriek
      return {
        cyl: 6,
        mainWave: 'sawtooth',
        subWave: 'square',
        harmWave: 'sawtooth',
        subRatio: 0.5,
        harmRatio: 3.0,
        detuneRatio: 1.012,
        formantHz: 840,
        formantQ: 4.5,
        timbreCutoff: 1.55,
        gritGain: 0.28,
        superchargerWhine: false,
      };
    case '2jz_gte':
    case 'rb26_dett':
      // Iconic straight-6 harmonic resonance (smooth 1.5x + 3.0x overtones)
      return {
        cyl: 6,
        mainWave: 'sawtooth',
        subWave: 'triangle',
        harmWave: 'sawtooth',
        subRatio: 0.5,
        harmRatio: 1.5,
        detuneRatio: 1.004,
        formantHz: 490,
        formantQ: 2.9,
        timbreCutoff: 1.24,
        gritGain: 0.24,
        superchargerWhine: false,
      };
    case 'diesel_30_turbo':
      // Heavy low-end torque diesel clatter & deep spool growl
      return {
        cyl: 4,
        mainWave: 'square',
        subWave: 'sawtooth',
        harmWave: 'triangle',
        subRatio: 0.5,
        harmRatio: 2.5,
        detuneRatio: 0.985,
        formantHz: 210,
        formantQ: 2.6,
        timbreCutoff: 0.72,
        gritGain: 0.36,
        superchargerWhine: false,
      };
    case 'v8_biturbo':
      // Cross-plane AMG V8 deep thunderous burble
      return {
        cyl: 8,
        mainWave: 'sawtooth',
        subWave: 'sawtooth',
        harmWave: 'triangle',
        subRatio: 0.375,
        harmRatio: 1.5,
        detuneRatio: 0.978,
        formantHz: 290,
        formantQ: 3.4,
        timbreCutoff: 0.92,
        gritGain: 0.32,
        superchargerWhine: false,
      };
    case 'v8_supercharged':
      // Muscle V8 Hellcat-style roar + loud roots supercharger belt whine!
      return {
        cyl: 8,
        mainWave: 'sawtooth',
        subWave: 'sawtooth',
        harmWave: 'square',
        subRatio: 0.375,
        harmRatio: 1.5,
        detuneRatio: 0.972,
        formantHz: 310,
        formantQ: 3.5,
        timbreCutoff: 1.02,
        gritGain: 0.35,
        superchargerWhine: true,
      };
    case 'v10_huracan':
      // Exotic odd-firing V10 F1-like howl
      return {
        cyl: 10,
        mainWave: 'sawtooth',
        subWave: 'triangle',
        harmWave: 'sawtooth',
        subRatio: 0.5,
        harmRatio: 2.5,
        detuneRatio: 1.008,
        formantHz: 760,
        formantQ: 4.0,
        timbreCutoff: 1.48,
        gritGain: 0.25,
        superchargerWhine: false,
      };
    case 'v12_svj':
      // Lamborghini V12 piercing crescendo
      return {
        cyl: 12,
        mainWave: 'sawtooth',
        subWave: 'triangle',
        harmWave: 'sawtooth',
        subRatio: 0.5,
        harmRatio: 2.0,
        detuneRatio: 1.005,
        formantHz: 920,
        formantQ: 4.4,
        timbreCutoff: 1.62,
        gritGain: 0.26,
        superchargerWhine: false,
      };
    case 'bike_i4_1000':
      // 14,500 RPM Litre Superbike screaming inline-4
      return {
        cyl: 4,
        mainWave: 'sawtooth',
        subWave: 'triangle',
        harmWave: 'sawtooth',
        subRatio: 0.5,
        harmRatio: 2.0,
        detuneRatio: 1.009,
        formantHz: 1020,
        formantQ: 3.8,
        timbreCutoff: 1.72,
        gritGain: 0.22,
        superchargerWhine: false,
      };
    default:
      return {
        cyl: 4,
        mainWave: 'sawtooth',
        subWave: 'triangle',
        harmWave: 'square',
        subRatio: 0.5,
        harmRatio: 2.0,
        detuneRatio: 1.003,
        formantHz: 420,
        formantQ: 2.2,
        timbreCutoff: 1.0,
        gritGain: 0.18,
        superchargerWhine: false,
      };
  }
}

function makeSoftClipCurve(drive = 22): Float32Array<ArrayBuffer> {
  const n = 256;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + drive) * x * 20 * (Math.PI / 180)) / (Math.PI + drive * Math.abs(x));
  }
  return curve;
}

/**
 * Pure Web Audio API real-time Multi-Engine Automotive & Open-World Sound Synthesizer.
 * - 12 Distinct ICE Acoustic Signatures (waveshaper exhaust saturation + exhaust formant resonance + firing harmonics)
 * - Supercharger belt whine (v8_supercharged) & Turbo spool + BOV flutter
 * - 2-Step Rev-Limiter ignition stutter + backfire gunshot pops while revving stationary
 * - Realistic EV Powertrain: pedestrian AVAS hum (<30 km/h) + dual-inverter PWM whine + regenerative pitch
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
  private iceFormant: BiquadFilterNode | null = null;
  private iceFilter: BiquadFilterNode | null = null;
  private iceMufflerShelf: BiquadFilterNode | null = null;
  private icePulseOsc: OscillatorNode | null = null;
  private icePulseGain: GainNode | null = null;
  private iceGain: GainNode | null = null;
  private exhaustNoiseSrc: AudioBufferSourceNode | null = null;
  private exhaustNoiseFilter: BiquadFilterNode | null = null;
  private exhaustNoiseGain: GainNode | null = null;
  private scWhineOsc: OscillatorNode | null = null;
  private scWhineGain: GainNode | null = null;
  private activeSwap: EngineSwapId = 'stock';
  private prevGear = 1;
  private shiftCutUntilMs = 0;

  // Continuous EV nodes (Inverter + AVAS pedestrian hum)
  private evWhineOsc: OscillatorNode | null = null;
  private evHarmOsc: OscillatorNode | null = null;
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

  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private started = false;
  private prevBoostPsi = 0;
  private prevThrottle = 0;
  private prevNosActive = false;
  private lastBackfireMs = 0;
  private lastBovMs = 0;
  private sirenPhase = 0;
  private limiterPhase = 0;
  private visibilityBound = false;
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

  public unlock(AudioCtxOverride?: typeof AudioContext): boolean {
    if (typeof window === 'undefined' && !AudioCtxOverride) return false;
    try {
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
      if (this.ctx.state === 'suspended' && !this.muted) {
        void this.ctx.resume().then(() => {
          this.publishDebugState();
        });
      }
      if (typeof document !== 'undefined' && !this.visibilityBound) {
        this.visibilityBound = true;
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible' && this.ctx && this.ctx.state === 'suspended' && !this.muted) {
            void this.ctx.resume().then(() => {
              this.publishDebugState();
            });
          }
        });
      }
      this.publishDebugState();
      return this.started;
    } catch {
      return false;
    }
  }

  public setMuted(next: boolean): void {
    this.muted = next;
    if (!next) {
      this.unlock();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(next ? 0 : TARGET_MASTER_GAIN, this.ctx.currentTime, 0.04);
    }
    this.publishDebugState({
      muted: next,
      masterGain: next ? 0 : TARGET_MASTER_GAIN,
    });
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public silence(): void {
    if (!this.ctx || !this.started) return;
    const now = this.ctx.currentTime;
    this.iceGain?.gain.setTargetAtTime(0, now, 0.04);
    this.exhaustNoiseGain?.gain.setTargetAtTime(0, now, 0.04);
    this.scWhineGain?.gain.setTargetAtTime(0, now, 0.04);
    this.evGain?.gain.setTargetAtTime(0, now, 0.04);
    this.evAvasGain?.gain.setTargetAtTime(0, now, 0.04);
    this.turboGain?.gain.setTargetAtTime(0, now, 0.04);
    this.boostGain?.gain.setTargetAtTime(0, now, 0.04);
    this.screechGain?.gain.setTargetAtTime(0, now, 0.04);
    this.sirenGain?.gain.setTargetAtTime(0, now, 0.04);
    this.publishDebugState({
      iceGain: 0,
      evGain: 0,
      evAvasGain: 0,
      active: false,
    });
  }

  private initGraph(ctx: AudioContext): void {
    this.started = true;
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 6;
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

    // 1. Multi-Oscillator ICE Engine + Exhaust Waveshaper + Formant Pipe Chain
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
    this.iceHarmOsc.type = 'square';
    this.iceHarmOsc.frequency.value = 96;

    const detuneGain = ctx.createGain();
    detuneGain.gain.value = 0.55;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.72;
    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.24;

    this.iceShaper = ctx.createWaveShaper();
    this.iceShaper.curve = makeSoftClipCurve(24);
    this.iceShaper.oversample = '2x';

    this.iceFormant = ctx.createBiquadFilter();
    this.iceFormant.type = 'peaking';
    this.iceFormant.frequency.value = 420;
    this.iceFormant.Q.value = 2.6;
    this.iceFormant.gain.value = 7.5;

    this.iceFilter = ctx.createBiquadFilter();
    this.iceFilter.type = 'lowpass';
    this.iceFilter.frequency.value = 320;
    this.iceFilter.Q.value = 1.6;

    // Warm muffler resonant chest thump (+5.5 dB low-end cabinet body instead of thin buzzer)
    this.iceMufflerShelf = ctx.createBiquadFilter();
    this.iceMufflerShelf.type = 'lowshelf';
    this.iceMufflerShelf.frequency.value = 105;
    this.iceMufflerShelf.gain.value = 5.5;

    this.iceGain = ctx.createGain();
    this.iceGain.gain.value = 0;

    // Subtle 4-stroke combustion firing pulse LFO modulating iceGain at low RPM
    this.icePulseOsc = ctx.createOscillator();
    this.icePulseOsc.type = 'sine';
    this.icePulseOsc.frequency.value = 18;
    this.icePulseGain = ctx.createGain();
    this.icePulseGain.gain.value = 0.02;
    this.icePulseOsc.connect(this.icePulseGain);
    this.icePulseGain.connect(this.iceGain.gain);
    this.icePulseOsc.start();

    this.iceMainOsc.connect(this.iceShaper);
    this.iceDetuneOsc.connect(detuneGain);
    detuneGain.connect(this.iceShaper);
    this.iceSubOsc.connect(subGain);
    subGain.connect(this.iceShaper);
    this.iceHarmOsc.connect(harmGain);
    harmGain.connect(this.iceShaper);

    this.iceShaper.connect(this.iceFormant);
    this.iceFormant.connect(this.iceFilter);
    this.iceFilter.connect(this.iceMufflerShelf);
    this.iceMufflerShelf.connect(this.iceGain);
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

    // 2. EV Powertrain Dual-Inverter + AVAS Low-Speed Pedestrian Sound
    this.evWhineOsc = ctx.createOscillator();
    this.evWhineOsc.type = 'sine';
    this.evWhineOsc.frequency.value = 240;

    this.evHarmOsc = ctx.createOscillator();
    this.evHarmOsc.type = 'triangle';
    this.evHarmOsc.frequency.value = 480;

    const evHarmMix = ctx.createGain();
    evHarmMix.gain.value = 0.28;

    this.evGain = ctx.createGain();
    this.evGain.gain.value = 0;

    this.evWhineOsc.connect(this.evGain);
    this.evHarmOsc.connect(evHarmMix);
    evHarmMix.connect(this.evGain);
    this.evGain.connect(this.masterGain);

    this.evWhineOsc.start();
    this.evHarmOsc.start();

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
    if (this.muted) {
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
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().then(() => this.publishDebugState());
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

      // Pedestrian AVAS futuristic low-speed hum (1..34 km/h)
      if (levels.evAvasVol > 0) {
        this.evAvasOsc?.frequency.setTargetAtTime(165 + absKmh * 5.2, now, 0.05);
        this.evAvasGain?.gain.setTargetAtTime(levels.evAvasVol, now, 0.06);
      } else {
        this.evAvasGain?.gain.setTargetAtTime(0, now, 0.08);
      }

      // Dual-inverter PWM harmonic whine + distinct regen descent tone
      const baseHz = 210 + speedNorm * 1350 + powerAbs * 360 + (t.evBoostActive ? 450 : 0);
      const harmHz = isRegen ? baseHz * 1.49 : baseHz * 2.01;
      this.evWhineOsc?.frequency.setTargetAtTime(baseHz, now, 0.04);
      this.evHarmOsc?.frequency.setTargetAtTime(harmHz, now, 0.04);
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

      const profile = getEngineAcousticProfile(t.engineSwap);
      if (this.activeSwap !== t.engineSwap) {
        this.activeSwap = t.engineSwap;
        if (this.iceMainOsc) this.iceMainOsc.type = profile.mainWave;
        if (this.iceSubOsc) this.iceSubOsc.type = profile.subWave;
        if (this.iceHarmOsc) this.iceHarmOsc.type = profile.harmWave;
      }

      const nowMsGear = performance.now();
      if (typeof t.gear === 'number' && t.gear !== this.prevGear) {
        if (t.gear > this.prevGear && t.rpm > 2600 && absThrottle > 0.25) {
          this.shiftCutUntilMs = nowMsGear + 72; // Crisp upshift ignition-cut burble
          if (t.rpm > t.redlineRpm * 0.58) this.playBackfirePop();
        }
        this.prevGear = t.gear;
      }
      const shiftGate = nowMsGear < this.shiftCutUntilMs ? 0.28 : 1.0;

      // Authentic 4-stroke firing frequency: (RPM / 60) * (cyl / 2)
      const fundamental = Math.max(22, (t.rpm / 60) * (profile.cyl / 2) * 0.72);
      const vtecKick = profile.vtecRpm && t.rpm > profile.vtecRpm ? 1.18 : 1.0;

      this.iceMainOsc?.frequency.setTargetAtTime(fundamental * vtecKick, now, 0.028);
      this.iceDetuneOsc?.frequency.setTargetAtTime(fundamental * profile.detuneRatio * vtecKick, now, 0.028);
      this.iceSubOsc?.frequency.setTargetAtTime(fundamental * profile.subRatio, now, 0.028);
      this.iceHarmOsc?.frequency.setTargetAtTime(fundamental * profile.harmRatio * vtecKick, now, 0.028);

      // Authentic lumpy combustion pulse at idle that smooths out at high RPM
      const pulseHz = Math.max(8, Math.min(48, (t.rpm / 60) * 0.5));
      this.icePulseOsc?.frequency.setTargetAtTime(pulseHz, now, 0.04);
      const pulseDepth = Math.max(0.004, (1 - Math.min(1, rpmNorm * 1.45)) * 0.042 * shiftGate);
      this.icePulseGain?.gain.setTargetAtTime(pulseDepth, now, 0.04);

      this.iceFormant?.frequency.setTargetAtTime(
        Math.min(2200, profile.formantHz * (0.74 + rpmNorm * 0.64)),
        now,
        0.04
      );
      if (this.iceFormant) this.iceFormant.Q.value = Math.min(2.8, profile.formantQ);

      // Tighter warmer lowpass eliminates harsh digital oscillator buzz
      const cutoff =
        (165 + rpmNorm * 1380 + absThrottle * 760 + (t.nosActive ? 720 : 0) + (t.isRevving ? 360 : 0)) *
        profile.timbreCutoff;
      this.iceFilter?.frequency.setTargetAtTime(Math.min(4200, cutoff), now, 0.032);
      this.iceGain?.gain.setTargetAtTime(levels.iceVol * shiftGate, now, 0.02);

      // Mechanical exhaust grit/rasp noise
      this.exhaustNoiseFilter?.frequency.setTargetAtTime(210 + rpmNorm * 1120, now, 0.045);
      const raspVol = (0.016 + rpmNorm * 0.058 + absThrottle * 0.046) * profile.gritGain * limiterGate * shiftGate;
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

      // Exhaust decel crackle OR 2-step stationary rev-limiter backfire pops!
      const shouldPop =
        (t.isBackfiring && nowMs - this.lastBackfireMs > 165) ||
        (t.rpm > t.redlineRpm * 0.65 &&
          t.throttle < 0.08 &&
          this.prevThrottle > 0.45 &&
          nowMs - this.lastBackfireMs > 360);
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
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isReverse ? 190 : 260, now);
    osc.frequency.exponentialRampToValueAtTime(isReverse ? 68 : 92, now + 0.065);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public dispose(): void {
    try {
      this.iceMainOsc?.stop();
      this.iceDetuneOsc?.stop();
      this.iceSubOsc?.stop();
      this.iceHarmOsc?.stop();
      this.exhaustNoiseSrc?.stop();
      this.scWhineOsc?.stop();
      this.evWhineOsc?.stop();
      this.evHarmOsc?.stop();
      this.evAvasOsc?.stop();
      this.turboOsc?.stop();
      this.boostNoiseSrc?.stop();
      this.screechSrc?.stop();
      this.sirenOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore teardown errors
    }
    this.ctx = null;
    this.started = false;
  }
}

export const worldAudio = new WorldAudioEngine();
