import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  detectXiaomiPad6,
  getDeviceHardwareBudget,
} from '../engine/perfUtils';
import { detectRecommendedGraphicsSettings } from '../engine/rtxPipeline';
import { resolveWetRoadParams } from '../engine/atmosphereSolver';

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
});
