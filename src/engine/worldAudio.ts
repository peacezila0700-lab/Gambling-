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
  wantedLevel: number;
}

/**
 * Pure Web Audio API real-time Automotive & Open-World Sound Synthesizer.
 * - ICE Multi-Harmonic RPM Synth: frequency = (RPM / 60) * (cylinders / 2) with swap-specific profiles
 *   (Stock I4, K20 VTEC crossover howl, 2JZ/RB26 I6, V8 rumble, V12 scream) + decel exhaust backfire
 * - EV Powertrain Synth: dual-harmonic inverter whine + regenerative braking sweep
 * - Turbo Spool Whistle + automatic Blow-Off Valve (BOV) flutter on throttle lift
 * - NOS / EV Ludicrous Overboost roar & turbine punch
 * - Tire Screech (filtered noise scaled by wheelSlipRatio / burnout)
 * - Foley: Crash metal crunch + glass shatter, lamppost topple clang, horn, police siren, footsteps, water splash
 */
export class WorldAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  // Continuous ICE nodes
  private iceMainOsc: OscillatorNode | null = null;
  private iceSubOsc: OscillatorNode | null = null;
  private iceHarmOsc: OscillatorNode | null = null;
  private iceFilter: BiquadFilterNode | null = null;
  private iceGain: GainNode | null = null;

  // Continuous EV nodes
  private evWhineOsc: OscillatorNode | null = null;
  private evHarmOsc: OscillatorNode | null = null;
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

  public unlock(): void {
    if (this.muted || typeof window === 'undefined') return;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (!this.started) {
        this.initGraph(this.ctx);
      }
    } catch {
      // Audio blocked until gesture
    }
  }

  public setMuted(next: boolean): void {
    this.muted = next;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(next ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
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
    this.masterGain.gain.value = this.muted ? 0 : 0.42;
    this.masterGain.connect(this.compressor);
    this.compressor.connect(ctx.destination);

    // Reusable 2-second white noise buffer for turbo/NOS/BOV/tires/crashes
    const sampleRate = ctx.sampleRate;
    this.noiseBuffer = ctx.createBuffer(1, sampleRate * 2, sampleRate);
    const ch = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < ch.length; i++) {
      ch[i] = Math.random() * 2 - 1;
    }

    // 1. ICE Engine Synth Chain
    this.iceMainOsc = ctx.createOscillator();
    this.iceMainOsc.type = 'sawtooth';
    this.iceMainOsc.frequency.value = 48;

    this.iceSubOsc = ctx.createOscillator();
    this.iceSubOsc.type = 'triangle';
    this.iceSubOsc.frequency.value = 24;

    this.iceHarmOsc = ctx.createOscillator();
    this.iceHarmOsc.type = 'square';
    this.iceHarmOsc.frequency.value = 96;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.65;
    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.18;

    this.iceFilter = ctx.createBiquadFilter();
    this.iceFilter.type = 'lowpass';
    this.iceFilter.frequency.value = 280;
    this.iceFilter.Q.value = 2.4;

    this.iceGain = ctx.createGain();
    this.iceGain.gain.value = 0;

    this.iceMainOsc.connect(this.iceFilter);
    this.iceSubOsc.connect(subGain);
    subGain.connect(this.iceFilter);
    this.iceHarmOsc.connect(harmGain);
    harmGain.connect(this.iceFilter);
    this.iceFilter.connect(this.iceGain);
    this.iceGain.connect(this.masterGain);

    this.iceMainOsc.start();
    this.iceSubOsc.start();
    this.iceHarmOsc.start();

    // 2. EV Powertrain Inverter Whine Chain
    this.evWhineOsc = ctx.createOscillator();
    this.evWhineOsc.type = 'sine';
    this.evWhineOsc.frequency.value = 240;

    this.evHarmOsc = ctx.createOscillator();
    this.evHarmOsc.type = 'triangle';
    this.evHarmOsc.frequency.value = 480;

    const evHarmMix = ctx.createGain();
    evHarmMix.gain.value = 0.25;

    this.evGain = ctx.createGain();
    this.evGain.gain.value = 0;

    this.evWhineOsc.connect(this.evGain);
    this.evHarmOsc.connect(evHarmMix);
    evHarmMix.connect(this.evGain);
    this.evGain.connect(this.masterGain);

    this.evWhineOsc.start();
    this.evHarmOsc.start();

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

  private getCylinderFactor(swap: EngineSwapId): { cyl: number; timbreCutoff: number } {
    switch (swap) {
      case 'k20_vtec':
        return { cyl: 4, timbreCutoff: 1.28 };
      case '2jz_gte':
      case 'rb26_dett':
        return { cyl: 6, timbreCutoff: 1.15 };
      case 'v8_biturbo':
        return { cyl: 8, timbreCutoff: 0.92 };
      case 'v12_svj':
        return { cyl: 12, timbreCutoff: 1.42 };
      default:
        return { cyl: 4, timbreCutoff: 1.0 };
    }
  }

  public updateVehicle(t: VehicleAudioTelemetry, dt: number): void {
    if (!this.ctx || !this.started || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const active = t.inVehicle && t.engineOn;
    const absThrottle = Math.abs(t.throttle);

    // Police siren modulation
    if (this.sirenOsc && this.sirenGain) {
      if (t.wantedLevel >= 1) {
        this.sirenPhase += dt * (t.wantedLevel >= 3 ? 4.4 : 2.6);
        const wail = 640 + Math.sin(this.sirenPhase) * 240;
        this.sirenOsc.frequency.setTargetAtTime(wail, now, 0.04);
        this.sirenGain.gain.setTargetAtTime(Math.min(0.085, 0.028 + t.wantedLevel * 0.012), now, 0.08);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, now, 0.12);
      }
    }

    if (!active) {
      this.iceGain?.gain.setTargetAtTime(0, now, 0.08);
      this.evGain?.gain.setTargetAtTime(0, now, 0.08);
      this.turboGain?.gain.setTargetAtTime(0, now, 0.06);
      this.boostGain?.gain.setTargetAtTime(0, now, 0.06);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    const rpmNorm = Math.max(0, Math.min(1.15, t.rpm / Math.max(6000, t.redlineRpm)));

    if (t.isEv) {
      // Silence ICE completely on EVs
      this.iceGain?.gain.setTargetAtTime(0, now, 0.05);
      this.turboGain?.gain.setTargetAtTime(0, now, 0.05);

      // Futuristic dual-harmonic EV inverter whine + regen tone
      const speedNorm = Math.min(1.2, Math.abs(t.speedKmH) / 240);
      const powerAbs = Math.min(1.2, Math.abs(t.evPowerKw) / 550);
      const isRegen = t.evPowerKw < -8;
      const baseHz = 180 + speedNorm * 1180 + powerAbs * 340 + (t.evBoostActive ? 420 : 0);
      const harmHz = isRegen ? baseHz * 1.48 : baseHz * 2.02;
      this.evWhineOsc?.frequency.setTargetAtTime(baseHz, now, 0.04);
      this.evHarmOsc?.frequency.setTargetAtTime(harmHz, now, 0.04);
      const targetEvVol =
        Math.abs(t.speedKmH) < 2 && powerAbs < 0.05
          ? 0.008
          : Math.min(0.24, 0.035 + speedNorm * 0.09 + powerAbs * 0.1 + (t.evBoostActive ? 0.07 : 0));
      this.evGain?.gain.setTargetAtTime(targetEvVol, now, 0.04);

      // EV Ludicrous Boost whoosh
      if (t.evBoostActive) {
        this.boostFilter?.frequency.setTargetAtTime(1650 + speedNorm * 1200, now, 0.05);
        this.boostGain?.gain.setTargetAtTime(0.14, now, 0.04);
      } else {
        this.boostGain?.gain.setTargetAtTime(0, now, 0.08);
      }
    } else {
      // Silence EV whine on ICE cars
      this.evGain?.gain.setTargetAtTime(0, now, 0.05);

      const { cyl, timbreCutoff } = this.getCylinderFactor(t.engineSwap);
      // Real 4-stroke firing frequency: (RPM / 60) * (cyl / 2)
      const fundamental = Math.max(24, (t.rpm / 60) * (cyl / 2) * 0.72);
      const vtecKick = t.engineSwap === 'k20_vtec' && t.rpm > 5800 ? 1.24 : 1.0;

      this.iceMainOsc?.frequency.setTargetAtTime(fundamental * vtecKick, now, 0.035);
      this.iceSubOsc?.frequency.setTargetAtTime(fundamental * 0.5, now, 0.035);
      this.iceHarmOsc?.frequency.setTargetAtTime(fundamental * 2.0 * vtecKick, now, 0.035);

      const cutoff = (190 + rpmNorm * 1650 + absThrottle * 850 + (t.nosActive ? 900 : 0)) * timbreCutoff;
      this.iceFilter?.frequency.setTargetAtTime(Math.min(5800, cutoff), now, 0.04);

      const iceVol = Math.min(0.32, 0.075 + rpmNorm * 0.12 + absThrottle * 0.09 + (t.nosActive ? 0.06 : 0));
      this.iceGain?.gain.setTargetAtTime(iceVol, now, 0.04);

      // Turbo Spool Whistle
      const boostNorm = Math.max(0, Math.min(1.2, t.boostPsi / 24));
      if (boostNorm > 0.08) {
        this.turboOsc?.frequency.setTargetAtTime(1350 + boostNorm * 4200, now, 0.06);
        this.turboGain?.gain.setTargetAtTime(boostNorm * 0.075, now, 0.05);
      } else {
        this.turboGain?.gain.setTargetAtTime(0, now, 0.08);
      }

      // Blow-Off Valve (BOV) flutter when lifting off high boost!
      const nowMs = performance.now();
      if (this.prevBoostPsi > 10 && t.throttle < 0.15 && this.prevThrottle > 0.45 && nowMs - this.lastBovMs > 520) {
        this.lastBovMs = nowMs;
        this.playBovFlutter(Math.min(1, this.prevBoostPsi / 22));
      }

      // Exhaust decel crackle / backfire when lifting off at high RPM
      if (t.rpm > t.redlineRpm * 0.68 && t.throttle < 0.08 && this.prevThrottle > 0.5 && nowMs - this.lastBackfireMs > 420) {
        this.lastBackfireMs = nowMs;
        this.playBackfirePop();
      }

      // NOS Boost Jet Roar
      if (t.nosActive) {
        this.boostFilter?.frequency.setTargetAtTime(880 + rpmNorm * 1400, now, 0.04);
        this.boostGain?.gain.setTargetAtTime(0.22, now, 0.03);
      } else {
        this.boostGain?.gain.setTargetAtTime(0, now, 0.08);
      }
    }

    // One-shot boost ignition punch when NOS or EV Boost turns on
    const boostNow = t.nosActive || t.evBoostActive;
    if (boostNow && !this.prevNosActive) {
      this.playBoostEngage(t.isEv);
    }
    this.prevNosActive = boostNow;
    this.prevBoostPsi = t.boostPsi;
    this.prevThrottle = t.throttle;

    // Tire Screech (drift / burnout)
    const slip = t.isBurnout ? 0.95 : Math.max(0, t.wheelSlipRatio - 0.24) * 1.3;
    if (slip > 0.06) {
      this.screechFilter?.frequency.setTargetAtTime(1950 + slip * 1100, now, 0.05);
      this.screechGain?.gain.setTargetAtTime(Math.min(0.18, slip * 0.16), now, 0.04);
    } else {
      this.screechGain?.gain.setTargetAtTime(0, now, 0.08);
    }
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
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.35, now);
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

    // Heavy bass impact thud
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

    // Metallic crunch + glass shatter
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

  public dispose(): void {
    try {
      this.iceMainOsc?.stop();
      this.iceSubOsc?.stop();
      this.iceHarmOsc?.stop();
      this.evWhineOsc?.stop();
      this.evHarmOsc?.stop();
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
