import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeVehicleAudioLevels,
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

    private makeParam(init = 0) {
      return {
        value: init,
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
