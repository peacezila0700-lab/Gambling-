import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialPcThermalState,
  derivePcHardwareSpecs,
  simulatePcThermalStep,
} from './pcThermals';
import { PcRigState } from '../types/game';

test('stock cooler thermally throttles high-TDP overclocked workstation while custom loop eliminates throttling', () => {
  const hotRig: PcRigState = {
    cpu: 3, // 253W i9
    gpu: 3, // 575W RTX 5090
    ram: 2,
    ssd: 2,
    motherboard: 1, // 750W PSU
    cooling: 0, // Stock box cooler!
    monitor: 2,
    camera: 1,
    mic: 1,
    chairDesk: 1,
    followers: 120,
    totalStreams: 0,
    totalVlogs: 0,
  };

  let stockThermal = createInitialPcThermalState(hotRig);
  for (let i = 0; i < 30; i++) {
    stockThermal = simulatePcThermalStep(stockThermal, hotRig, 'ai_compute', 'balanced', true, 1.0, 29);
  }
  assert.equal(stockThermal.isThermalThrottling, true, `Expected stock cooler to throttle, CPU=${stockThermal.cpuTempC}C`);
  assert.ok(stockThermal.throttlePenaltyPct > 0);
  assert.equal(stockThermal.isPsuWarning, true, `Expected 750W PSU overload warning on 5090+i9 OC (${stockThermal.totalWatts}W)`);

  const cooledRig: PcRigState = {
    ...hotRig,
    motherboard: 3, // 1300W PSU
    cooling: 3, // Custom EKWB loop
  };
  let loopThermal = createInitialPcThermalState(cooledRig);
  for (let i = 0; i < 30; i++) {
    loopThermal = simulatePcThermalStep(loopThermal, cooledRig, 'ai_compute', 'turbo', true, 1.0, 29);
  }
  assert.equal(loopThermal.isThermalThrottling, false, `Expected custom loop not to throttle, CPU=${loopThermal.cpuTempC}C GPU=${loopThermal.gpuTempC}C`);
  assert.equal(loopThermal.isPsuWarning, false);
  assert.ok(loopThermal.estimatedFps > stockThermal.estimatedFps, 'Cooled rig maintains higher FPS without throttling');
});

test('turbo fan profile keeps temps cooler than silent fan profile and hardware specs scale accurately', () => {
  const midRig: PcRigState = {
    cpu: 2,
    gpu: 2,
    ram: 2,
    ssd: 2,
    motherboard: 2,
    cooling: 1,
    monitor: 1,
    camera: 1,
    mic: 1,
    chairDesk: 1,
    followers: 120,
    totalStreams: 0,
    totalVlogs: 0,
  };
  const specs = derivePcHardwareSpecs(midRig);
  assert.equal(specs.psuCapacityW, 1000);
  assert.equal(specs.ramGb, 32);

  let silent = createInitialPcThermalState(midRig);
  let turbo = createInitialPcThermalState(midRig);
  for (let i = 0; i < 25; i++) {
    silent = simulatePcThermalStep(silent, midRig, 'gaming_4k', 'silent', false, 1.0);
    turbo = simulatePcThermalStep(turbo, midRig, 'gaming_4k', 'turbo', false, 1.0);
  }
  assert.ok(turbo.cpuTempC < silent.cpuTempC, `Expected turbo (${turbo.cpuTempC}C) cooler than silent (${silent.cpuTempC}C)`);
  assert.ok(turbo.fanRpm > silent.fanRpm);
});
