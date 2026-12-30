import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAdaptivePixelRatio,
  computeHighSpeedDrivingLod,
  detectXiaomiPad6,
  getDeviceHardwareBudget,
} from '../engine/perfUtils';
import {
  computeFramePacingStats,
  readRealMemorySnapshot,
  RealHardwareMonitor,
} from '../engine/realHardwareMonitor';
import { detectRecommendedGraphicsSettings } from '../engine/rtxPipeline';
import { resolveWetRoadParams } from '../engine/atmosphereSolver';
import { HANDCRAFTED_SPLINE_ROADS } from '../engine/handcraftedRoads';
import { resolveVehicleGlbAsset } from '../engine/vehicleController';

describe('Xiaomi Pad 6 Optimization & Anti-Mud Wet-Road Regressions', () => {
  it('detects Xiaomi Pad 6 by model UA strings, Adreno 650 tablet, and ?device=xiaomi_pad6 override', () => {
    assert.equal(
      detectXiaomiPad6(
        'Mozilla/5.0 (Linux; Android 13; 23043RP34G) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        '',
        { width: 1280, height: 800, dpr: 2.25, maxTouchPoints: 5 },
        ''
      ),
      true
    );

    assert.equal(
      detectXiaomiPad6(
        'Mozilla/5.0 (Linux; Android 14; 23043RP34C) AppleWebKit/537.36',
        '',
        { width: 1440, height: 900, dpr: 2.0, maxTouchPoints: 5 },
        ''
      ),
      true
    );

    assert.equal(
      detectXiaomiPad6(
        'Mozilla/5.0 (Linux; Android 13; Xiaomi Pad 6) AppleWebKit/537.36',
        '',
        { width: 1280, height: 800, dpr: 2.0, maxTouchPoints: 5 },
        ''
      ),
      true
    );

    assert.equal(
      detectXiaomiPad6(
        'Mozilla/5.0 (Linux; Android 13; Mi Pad 6) AppleWebKit/537.36',
        '',
        { width: 1280, height: 800, dpr: 2.0, maxTouchPoints: 5 },
        ''
      ),
      true
    );

    assert.equal(
      detectXiaomiPad6(
        'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36',
        'ANGLE (Qualcomm, Adreno (TM) 650, OpenGL ES 3.2)',
        { width: 1280, height: 800, dpr: 2.25, maxTouchPoints: 5 },
        ''
      ),
      true
    );

    assert.equal(
      detectXiaomiPad6(
        'Mozilla/5.0 (X11; Linux x86_64) Chrome/126.0.0.0',
        'SwiftShader',
        { width: 1280, height: 800, dpr: 1, maxTouchPoints: 0 },
        '?device=xiaomi_pad6'
      ),
      true
    );

    assert.equal(
      detectXiaomiPad6(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        'NVIDIA GeForce RTX 4070',
        { width: 1920, height: 1080, dpr: 1, maxTouchPoints: 0 },
        ''
      ),
      false
    );
  });

  it('returns dedicated Xiaomi Pad 6 TBDR budget (DPR <= 1.2, 60fps, 1-cascade 1024 shadow, no postFX)', () => {
    const hw = getDeviceHardwareBudget({
      searchStr: '?device=xiaomi_pad6',
      userAgent: 'Mozilla/5.0 (Linux; Android 13; 23043RP34G)',
    });
    assert.equal(hw.profile, 'xiaomi_pad6');
    assert.ok(hw.maxDpr <= 1.2, `expected maxDpr <= 1.2, got ${hw.maxDpr}`);
    assert.equal(hw.fpsCap, 60);
    assert.equal(hw.shadowCascades, 1);
    assert.equal(hw.shadowMapSize, 1024);
    assert.equal(hw.enablePostFx, false);
    assert.equal(hw.interiorPointLightShadows, false);
    assert.equal(hw.disableBackdropBlur, true);
    assert.equal(hw.activeChunkRadius, 1);
  });

  it('recommends single-pass non-postFX graphics settings for Xiaomi Pad 6', () => {
    const rec = detectRecommendedGraphicsSettings({ searchStr: '?device=xiaomi_pad6' });
    assert.equal(rec.shadows, true);
    assert.equal(rec.shadowQuality, 'low');
    assert.equal(rec.bloom, false);
    assert.equal(rec.gtao, false);
    assert.equal(rec.smaa, false);
    assert.equal(rec.ssr, false);
    assert.equal(rec.postFx, false);
    assert.equal(rec.fpsCap, 60);
  });

  it('keeps wet asphalt rough enough to prevent muddy flat mirror glare', () => {
    const wet = resolveWetRoadParams(1.0);
    assert.ok(wet.cityRoughness >= 0.38, `expected cityRoughness >= 0.38, got ${wet.cityRoughness}`);
    assert.ok(wet.highwayRoughness >= 0.35, `expected highwayRoughness >= 0.35, got ${wet.highwayRoughness}`);
    assert.ok(wet.cityEnvMapIntensity <= 0.75, `expected cityEnvMapIntensity <= 0.75, got ${wet.cityEnvMapIntensity}`);
    assert.ok(wet.highwayEnvMapIntensity <= 0.75, `expected highwayEnvMapIntensity <= 0.75, got ${wet.highwayEnvMapIntensity}`);
  });

  it('scales high-speed driving LOD across full, fast_cruise, and hyper_speed tiers', () => {
    const full = computeHighSpeedDrivingLod(40);
    assert.equal(full.detailMode, 'full');
    assert.equal(full.shedSideFoliageProps, false);
    assert.equal(full.skipRearChunks, false);
    assert.equal(full.shadowUpdateStride, 1);

    const cruise = computeHighSpeedDrivingLod(100);
    assert.equal(cruise.detailMode, 'fast_cruise');
    assert.equal(cruise.shedSideFoliageProps, true);
    assert.equal(cruise.pauseDistantPeds, true);
    assert.equal(cruise.skipRearChunks, false);
    assert.ok(cruise.cameraFarScale < 1.0 && cruise.dprScale < 1.0);

    const hyper = computeHighSpeedDrivingLod(180);
    assert.equal(hyper.detailMode, 'hyper_speed');
    assert.equal(hyper.shedSideFoliageProps, true);
    assert.equal(hyper.skipRearChunks, true);
    assert.equal(hyper.shadowUpdateStride, 3);
    assert.ok(hyper.cameraFarScale < cruise.cameraFarScale);
  });

  it('registers all 5 curved handcrafted spline roads with >= 4 control points each', () => {
    const expectedIds = [
      'chao_phraya_scurve',
      'bkk_touge_pass',
      'sukhumvit_sweep',
      'bkk_outer_ring_curve',
      'coastal_bay_highway',
    ];
    for (const id of expectedIds) {
      const road = HANDCRAFTED_SPLINE_ROADS.find((r) => r.id === id);
      assert.ok(road, `expected spline road ${id} to exist`);
      assert.ok(
        road.controlPoints.length >= 4,
        `expected ${id} to have >= 4 control points, got ${road.controlPoints.length}`
      );
    }
  });

  it('maps distinct vehicle GLB silhouettes and preserves authentic Thai liveries', () => {
    const tuktuk = resolveVehicleGlbAsset('bkk_tuktuk', 'compact');
    assert.equal(tuktuk?.key, 'veh_tuktuk_bkk');
    assert.equal(tuktuk?.preserveLivery, true);

    const taxi = resolveVehicleGlbAsset('bkk_taxi', 'sedan');
    assert.equal(taxi?.key, 'veh_taxi_bkk');
    assert.equal(taxi?.preserveLivery, true);

    const interceptor = resolveVehicleGlbAsset('bkk_interceptor', 'sedan');
    assert.equal(interceptor?.key, 'police_car');
    assert.equal(interceptor?.preserveLivery, true);

    assert.equal(resolveVehicleGlbAsset('porsche_911_gt3', 'supercar')?.key, 'veh_porsche_gt');
    assert.equal(resolveVehicleGlbAsset('jdm_coupe', 'coupe')?.key, 'veh_jdm_coupe');
    assert.equal(resolveVehicleGlbAsset('ev_suv_flagship', 'suv')?.key, 'suv_black');
    assert.equal(resolveVehicleGlbAsset('euro_gt', 'sedan')?.key, 'sedan_silver');
  });

  it('computes real avg FPS, 1% low FPS, and max spike from measured frame times', () => {
    const samples = Array.from({ length: 98 }, () => 16.0);
    samples.push(40.0, 50.0); // 2 stutter frames -> p99 = 50ms (20 FPS), max = 50ms
    const stats = computeFramePacingStats(samples);
    assert.ok(stats.fps >= 55 && stats.fps <= 62, `expected avg fps ~60, got ${stats.fps}`);
    assert.equal(stats.fps1Low, 20);
    assert.equal(stats.maxSpikeMs, 50);

    const empty = computeFramePacingStats([]);
    assert.equal(empty.fps, 0);
    assert.equal(empty.fps1Low, 0);
    assert.equal(empty.maxSpikeMs, 0);
  });

  it('reads real Chromium memory metrics and strictly returns null when browser hides them', () => {
    const hidden = readRealMemorySnapshot({}, {});
    assert.equal(hidden.ramUsedMb, null);
    assert.equal(hidden.ramTotalMb, null);
    assert.equal(hidden.ramLimitGb, null);
    assert.equal(hidden.ramHeapPct, null);
    assert.equal(hidden.deviceRamGb, null);

    const real = readRealMemorySnapshot(
      {
        memory: {
          usedJSHeapSize: 256 * 1024 * 1024,
          totalJSHeapSize: 512 * 1024 * 1024,
          jsHeapSizeLimit: 2 * 1024 * 1024 * 1024,
        },
      },
      { deviceMemory: 8 }
    );
    assert.equal(real.ramUsedMb, 256);
    assert.equal(real.ramTotalMb, 512);
    assert.equal(real.ramLimitGb, 2);
    assert.equal(real.ramHeapPct, 12.5);
    assert.equal(real.deviceRamGb, 8);
  });

  it('allows adaptive DPR to scale below 1.0 under high-speed fill-rate pressure', () => {
    assert.equal(computeAdaptivePixelRatio(25, 0.9, 0.82, true), 0.8);
    assert.equal(computeAdaptivePixelRatio(12, 0.7, 0.82, true), 0.75);
  });

  it('ignores >4500ms pause gaps and clears stale timing samples on resetTiming()', () => {
    const mon = new RealHardwareMonitor(null, true);
    mon.recordFrame(16.0, 2.0, 3.0);
    mon.recordFrame(14532.7, 2.0, 3.0); // Start menu / tab-hidden pause gap must be ignored
    mon.recordFrame(17.0, 2.5, 3.5);

    const mockRenderer = {
      info: {
        render: { calls: 120, triangles: 80000 },
        memory: { geometries: 40, textures: 25 },
        programs: [{}, {}],
      },
      getPixelRatio: () => 1.0,
    } as unknown as Parameters<RealHardwareMonitor['buildSnapshot']>[0];

    const snap = mon.buildSnapshot(mockRenderer, 'xiaomi_pad6', 'MockGPU');
    assert.ok(snap.fps >= 55 && snap.fps <= 65, `expected active gameplay fps ~60, got ${snap.fps}`);
    assert.ok(snap.maxSpikeMs <= 20, `pause gap should not poison spike, got ${snap.maxSpikeMs}`);

    mon.resetTiming();
    const afterReset = mon.buildSnapshot(mockRenderer, 'xiaomi_pad6', 'MockGPU');
    assert.equal(afterReset.fps, 0);
    assert.equal(afterReset.maxSpikeMs, 0);
    mon.dispose();
  });
});
