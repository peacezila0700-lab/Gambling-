import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeVehicleAudioLevels,
  resolveEngineAcousticProfile,
  TARGET_MASTER_GAIN,
  VehicleAudioTelemetry,
  WorldAudioEngine,
} from './worldAudio';

const baseTelemetry: VehicleAudioTelemetry = {
  inVehicle: true,
  engineOn: true,
  isEv: false,
  engineSwap: 'stock',
  rpm: 900,
  redlineRpm: 7200,
  speedKmH: 0,
  throttle: 0,
  boostPsi: 0,
  nosActive: false,
  evBoostActive: false,
  evPowerKw: 0,
  wheelSlipRatio: 0,
  isBurnout: false,
  isRevving: false,
  isBackfiring: false,
  wantedLevel: 0,
};

function createMockAudioContextClass(initialState: 'suspended' | 'running' = 'suspended') {
  return class MockAudioContext {
    public state: AudioContextState = initialState;
    public sampleRate = 44100;
    public currentTime = 1.25;
    public destination = {};
    public resumeCalls = 0;
    public suspendCalls = 0;

    private makeParam(init = 0) {
      return {
        value: init,
        cancelScheduledValues() {},
        setTargetAtTime(v: number) {
          this.value = v;
        },
        setValueAtTime(v: number) {
          this.value = v;
        },
        linearRampToValueAtTime(v: number) {
          this.value = v;
        },
        exponentialRampToValueAtTime(v: number) {
          this.value = v;
        },
      };
    }

    public resume(): Promise<void> {
      this.resumeCalls += 1;
      this.state = 'running';
      return Promise.resolve();
    }

    public suspend(): Promise<void> {
      this.suspendCalls += 1;
      this.state = 'suspended';
      return Promise.resolve();
    }

    public createDynamicsCompressor() {
      return {
        threshold: this.makeParam(),
        knee: this.makeParam(),
        ratio: this.makeParam(),
        attack: this.makeParam(),
        release: this.makeParam(),
        connect() {},
      };
    }

    public createGain() {
      return {
        gain: this.makeParam(1),
        connect() {},
      };
    }

    public createBuffer(_ch: number, len: number) {
      const data = new Float32Array(len);
      return {
        getChannelData: () => data,
      };
    }

    public createOscillator() {
      return {
        type: 'sine' as OscillatorType,
        frequency: this.makeParam(440),
        connect() {},
        start() {},
        stop() {},
      };
    }

    public createWaveShaper() {
      return {
        curve: null,
        oversample: 'none',
        connect() {},
      };
    }

    public createBiquadFilter() {
      return {
        type: 'lowpass' as BiquadFilterType,
        frequency: this.makeParam(440),
        Q: this.makeParam(1),
        gain: this.makeParam(0),
        connect() {},
      };
    }

    public createBufferSource() {
      return {
        buffer: null,
        loop: false,
        connect() {},
        start() {},
        stop() {},
      };
    }

    public close(): Promise<void> {
      this.state = 'closed';
      return Promise.resolve();
    }
  } as unknown as typeof AudioContext;
}

test('computeVehicleAudioLevels produces audible ICE idle and stronger rev/throttle levels', () => {
  const idle = computeVehicleAudioLevels(baseTelemetry, false);
  assert.equal(idle.active, true);
  assert.equal(idle.masterVol, TARGET_MASTER_GAIN);
  assert.ok(idle.iceVol >= 0.1, `Expected audible ICE idle >= 0.1, got ${idle.iceVol}`);
  assert.equal(idle.evVol, 0);

  const highRpm = computeVehicleAudioLevels(
    { ...baseTelemetry, rpm: 6800, throttle: 1, nosActive: true },
    false
  );
  assert.ok(highRpm.iceVol > idle.iceVol);
  assert.ok(highRpm.boostVol > 0);
});

test('computeVehicleAudioLevels handles EV AVAS low-speed hum and high-speed inverter whine', () => {
  const evSlow = computeVehicleAudioLevels(
    { ...baseTelemetry, isEv: true, speedKmH: 18, evPowerKw: 80 },
    false
  );
  assert.equal(evSlow.active, true);
  assert.equal(evSlow.iceVol, 0);
  assert.ok(evSlow.evAvasVol > 0.04, 'EV below 34 km/h should emit pedestrian AVAS hum');
  assert.ok(evSlow.evVol > 0.04);

  const evFast = computeVehicleAudioLevels(
    { ...baseTelemetry, isEv: true, speedKmH: 160, evPowerKw: 380, evBoostActive: true },
    false
  );
  assert.equal(evFast.evAvasVol, 0);
  assert.ok(evFast.evVol > evSlow.evVol);
  assert.ok(evFast.boostVol > 0);
});

test('computeVehicleAudioLevels zeroes vehicle outputs when exiting car, engine off, or muted', () => {
  const exited = computeVehicleAudioLevels({ ...baseTelemetry, inVehicle: false, wantedLevel: 2 }, false);
  assert.equal(exited.active, false);
  assert.equal(exited.iceVol, 0);
  assert.equal(exited.evVol, 0);
  assert.ok(exited.sirenVol > 0, 'Police siren still plays on-foot during wanted chase');

  const off = computeVehicleAudioLevels({ ...baseTelemetry, engineOn: false }, false);
  assert.equal(off.iceVol, 0);

  const muted = computeVehicleAudioLevels({ ...baseTelemetry, wantedLevel: 3 }, true);
  assert.equal(muted.active, false);
  assert.equal(muted.masterVol, 0);
  assert.equal(muted.iceVol, 0);
  assert.equal(muted.sirenVol, 0);
});

test('WorldAudioEngine unlocks suspended AudioContext, updates gains, and silences cleanly', async () => {
  const engine = new WorldAudioEngine();
  const MockCtx = createMockAudioContextClass('suspended');
  const unlocked = engine.unlock(MockCtx);
  assert.equal(unlocked, true);

  // Let resume microtask settle
  await Promise.resolve();

  engine.updateVehicle({ ...baseTelemetry, rpm: 4500, throttle: 0.9, speedKmH: 92 }, 0.016);
  const drivingState = engine.getDebugState();
  assert.equal(drivingState.started, true);
  assert.equal(drivingState.ctxState, 'running');
  assert.equal(drivingState.active, true);
  assert.ok(drivingState.iceGain > 0.15);

  // Exiting vehicle must fade gains to zero cleanly
  engine.updateVehicle({ ...baseTelemetry, inVehicle: false, speedKmH: 0 }, 0.016);
  const exitedState = engine.getDebugState();
  assert.equal(exitedState.active, false);
  assert.equal(exitedState.iceGain, 0);

  // Muting then unmuting restores active output
  engine.setMuted(true);
  assert.equal(engine.isMuted(), true);
  engine.updateVehicle({ ...baseTelemetry, rpm: 5000, throttle: 1 }, 0.016);
  assert.equal(engine.getDebugState().iceGain, 0);

  engine.setMuted(false);
  engine.updateVehicle({ ...baseTelemetry, rpm: 5000, throttle: 1 }, 0.016);
  assert.ok(engine.getDebugState().iceGain > 0.15);

  // silence() zeroes gains without destroying started state
  engine.silence();
  const silenced = engine.getDebugState();
  assert.equal(silenced.started, true);
  assert.equal(silenced.iceGain, 0);
  assert.equal(silenced.active, false);
});

test('resolveEngineAcousticProfile maps factory models to authentic rhythmic cylinder signatures instead of generic 4-cyl', () => {
  const lambo = resolveEngineAcousticProfile('stock', 'lambo_revuelto', 'supercar');
  const ferrari = resolveEngineAcousticProfile('stock', 'ferrari_f8', 'supercar');
  const porsche = resolveEngineAcousticProfile('stock', 'porsche_911_gt3', 'coupe');
  const gtr = resolveEngineAcousticProfile('stock', 'nissan_gtr_r35', 'coupe');
  const amg = resolveEngineAcousticProfile('stock', 'mercedes_amg_g63', 'suv');
  const bike = resolveEngineAcousticProfile('stock', 'ducati_panigale', 'bike');

  assert.equal(lambo.cyl, 12);
  assert.equal(ferrari.cyl, 8);
  assert.equal(porsche.cyl, 6);
  assert.equal(gtr.cyl, 6);
  assert.equal(amg.cyl, 8);
  assert.equal(bike.signatureId, 'bike_i4_1000');
  assert.ok(amg.lopeDepth >= 0.35, `Expected muscular V8 rhythmic lopeDepth >= 0.35, got ${amg.lopeDepth}`);
  assert.ok(lambo.formantHz > amg.formantHz * 2.2, 'Exotic V12 header resonance must sing far higher than muscle V8');
  assert.notEqual(ferrari.signatureId, amg.signatureId, 'Flat-plane Italian V8 must differ from cross-plane AMG V8');
});

test('WorldAudioEngine handles all 4 EV sound profiles and playRevPreview cleanly', async () => {
  const engine = new WorldAudioEngine();
  const MockCtx = createMockAudioContextClass('running');
  engine.unlock(MockCtx);
  await Promise.resolve();

  for (const profile of ['taycan_sport', 'rimac_turbine', 'cyber_bass', 'stealth_silent'] as const) {
    engine.updateVehicle(
      { ...baseTelemetry, isEv: true, speedKmH: 120, evPowerKw: 420, evSoundProfile: profile },
      0.016
    );
    assert.equal(engine.getDebugState().active, true);
    assert.ok(engine.getDebugState().evGain > 0);
  }

  // Stealth silent must be quieter than Taycan Sport at identical speed/power
  const taycanLevels = computeVehicleAudioLevels(
    { ...baseTelemetry, isEv: true, speedKmH: 120, evPowerKw: 400, evSoundProfile: 'taycan_sport' },
    false
  );
  const stealthLevels = computeVehicleAudioLevels(
    { ...baseTelemetry, isEv: true, speedKmH: 120, evPowerKw: 400, evSoundProfile: 'stealth_silent' },
    false
  );
  assert.ok(stealthLevels.evVol < taycanLevels.evVol, 'Stealth EV profile must be quieter than Taycan Sport');

  // Live Garage rev preview works for both ICE and EV without throwing
  assert.equal(
    engine.playRevPreview({
      isEv: false,
      engineSwap: 'v8_biturbo',
      camStage: 2,
      exhaustTune: 'antilag',
      redlineRpm: 8400,
    }),
    true
  );
  assert.equal(
    engine.playRevPreview({
      isEv: true,
      engineSwap: 'ev_quad_hyper',
      evSoundProfile: 'rimac_turbine',
    }),
    true
  );
});

test('WorldAudioEngine immediately zeroes gains, suspends on background/pause, and refuses to resume while hidden or paused', async () => {
  const engine = new WorldAudioEngine();
  const ctxRef: { current: { resumeCalls: number; suspendCalls: number; state: string } | null } = {
    current: null,
  };
  const BaseMock = createMockAudioContextClass('running') as unknown as new () => AudioContext & {
    resumeCalls: number;
    suspendCalls: number;
  };
  class TrackingMock extends BaseMock {
    constructor() {
      super();
      ctxRef.current = this;
    }
  }

  engine.unlock(TrackingMock as unknown as typeof AudioContext);
  await Promise.resolve();
  assert.ok(ctxRef.current);
  const createdCtx = ctxRef.current;
  engine.updateVehicle({ ...baseTelemetry, rpm: 4800, throttle: 0.9, speedKmH: 85 }, 0.016);
  assert.equal(engine.getDebugState().active, true);
  assert.ok(engine.getDebugState().iceGain > 0.1);

  // Leaving/backgrounding app MUST zero gains instantly & suspend AudioContext
  engine.suspendForBackground();
  await Promise.resolve();
  assert.equal(engine.getDebugState().active, false);
  assert.equal(engine.getDebugState().masterGain, 0);
  assert.equal(engine.getDebugState().iceGain, 0);
  assert.equal(createdCtx.suspendCalls, 1);
  assert.equal(createdCtx.state, 'suspended');

  const resumesBeforeBgTick = createdCtx.resumeCalls;
  // Stale simulation tick while backgrounded MUST NOT resume AudioContext!
  engine.updateVehicle({ ...baseTelemetry, rpm: 6200, throttle: 1, speedKmH: 140 }, 0.016);
  assert.equal(createdCtx.resumeCalls, resumesBeforeBgTick);
  assert.equal(engine.getDebugState().active, false);
  assert.equal(engine.getDebugState().iceGain, 0);

  // Returning to foreground resumes cleanly
  engine.resumeFromBackground();
  await Promise.resolve();
  assert.equal(createdCtx.state, 'running');
  engine.updateVehicle({ ...baseTelemetry, rpm: 4200, throttle: 0.7, speedKmH: 70 }, 0.016);
  assert.equal(engine.getDebugState().active, true);
  assert.ok(engine.getDebugState().iceGain > 0.1);

  // Paused (start menu / ending modal) also suspends & refuses resume from updateVehicle
  engine.setPaused(true);
  await Promise.resolve();
  assert.equal(createdCtx.state, 'suspended');
  assert.equal(engine.getDebugState().masterGain, 0);
  const resumesBeforePauseTick = createdCtx.resumeCalls;
  engine.updateVehicle({ ...baseTelemetry, rpm: 5000, throttle: 1, speedKmH: 90 }, 0.016);
  assert.equal(createdCtx.resumeCalls, resumesBeforePauseTick);

  engine.setPaused(false);
  await Promise.resolve();
  assert.equal(createdCtx.state, 'running');

  engine.dispose();
  assert.equal(createdCtx.state, 'closed');
});
