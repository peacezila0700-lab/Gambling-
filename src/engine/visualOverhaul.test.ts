import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  RichSkeletalSlot,
  applyMorphTargetsSafe,
  computeLocomotionBlendWeights,
  createFacialAnimState,
  resolveRichSkeletalSlot,
  selectCharacterModelForOutfit,
  stepFacialAnim,
} from './characterAnimationController';
import { computeCinematicPostFxParams, getPresetDefaults } from './rtxPipeline';
import { planChunkRealisticFoliageAndProps } from './realisticFoliageAndProps';
import fs from 'node:fs';
import path from 'node:path';
import { getChunkDetailTier } from './worldChunkStreamer';
import { INTERIOR_GLB_DEFAULTS } from './propAssetCache';
import { harmonizeStylizedObject } from './stylizedMaterialPass';

describe('Full Overhaul Phase 1 — Realistic Characters, Locomotion, ARKit Morphs, N8AO & Foliage', () => {
  it('selectCharacterModelForOutfit maps every outfit to a realistic CC0 rigged character GLB', () => {
    assert.equal(selectCharacterModelForOutfit({ outfitId: 'bkk_street_01', styleTag: 'streetwear' }), 'player_street');
    assert.equal(selectCharacterModelForOutfit({ outfitId: 'ceo_bespoke', styleTag: 'suit', nameTh: 'สูท CEO' }), 'player_ceo');
    assert.equal(selectCharacterModelForOutfit({ outfitId: 'grab_rider', nameTh: 'ชุดไรเดอร์' }), 'player_rider');
    assert.equal(selectCharacterModelForOutfit({ outfitId: 'mafia_boss', brandTh: 'Chrome Hearts' }), 'player_gangster');
    assert.equal(selectCharacterModelForOutfit({ outfitId: 'swat_police', nameTh: 'ชุดตำรวจ' }), 'npc_police');
    assert.equal(selectCharacterModelForOutfit({ outfitId: 'lady_dress', styleTag: 'dress' }), 'npc_woman_exec');
  });

  it('computeLocomotionBlendWeights keeps normalized weights and increases stride timeScale smoothly', () => {
    const idle = computeLocomotionBlendWeights(0);
    assert.equal(idle.idleWeight, 1);
    assert.equal(idle.walkWeight, 0);
    assert.equal(idle.runWeight, 0);

    const slowWalk = computeLocomotionBlendWeights(1.4);
    assert.ok(Math.abs(slowWalk.idleWeight + slowWalk.walkWeight + slowWalk.runWeight - 1) < 1e-6);
    assert.ok(slowWalk.walkWeight > 0 && slowWalk.idleWeight > 0);

    const jog = computeLocomotionBlendWeights(4.8);
    assert.ok(Math.abs(jog.idleWeight + jog.walkWeight + jog.runWeight - 1) < 1e-6);
    assert.ok(jog.walkWeight > 0 && jog.runWeight > 0);

    const sprint = computeLocomotionBlendWeights(11.0);
    assert.equal(sprint.runWeight, 1);
    assert.ok(sprint.runTimeScale > jog.runTimeScale);
  });

  it('resolveRichSkeletalSlot uses dedicated optical mocap clips when available and falls back cleanly', () => {
    const richSet = new Set<RichSkeletalSlot>([
      'idle', 'walk', 'run', 'jump', 'fall', 'land', 'punch', 'sit',
      'enter_car', 'exit_car', 'phone', 'interact', 'walk_back', 'strafe_left', 'strafe_right',
    ]);
    assert.equal(resolveRichSkeletalSlot('punch', richSet).slot, 'punch');
    assert.equal(resolveRichSkeletalSlot('jump', richSet).slot, 'jump');
    assert.equal(resolveRichSkeletalSlot('sit', richSet).slot, 'sit');
    assert.equal(resolveRichSkeletalSlot('enter_car', richSet).slot, 'interact');
    assert.equal(resolveRichSkeletalSlot('exit_car', richSet).slot, 'idle');
    assert.equal(resolveRichSkeletalSlot('idle', richSet, { holdingPhone: true }).slot, 'phone');
    assert.equal(resolveRichSkeletalSlot('walk', richSet, { movingBackward: true }).slot, 'walk_back');

    const basicSet = new Set<RichSkeletalSlot>(['idle', 'walk', 'run']);
    assert.equal(resolveRichSkeletalSlot('punch', basicSet).slot, 'run');
    assert.equal(resolveRichSkeletalSlot('sit', basicSet).slot, 'idle');
  });

  it('stepFacialAnim emits ARKit blendshape weights and applyMorphTargetsSafe drives ARKit morph meshes', () => {
    const fState = createFacialAnimState(3.05);
    const frame = stepFacialAnim(fState, 0.1, {
      targetGazeYaw: 0.1,
      targetGazePitch: 0,
      expression: 'happy',
      speaking: true,
      exertion: 0.2,
      randomValue: 0.5,
    });
    assert.ok(frame.morphWeights.eyeBlinkLeft > 0);
    assert.equal(frame.morphWeights.eyeBlinkLeft, frame.morphWeights.eyeBlinkRight);
    assert.ok(frame.morphWeights.mouthSmileLeft > 0.5);
    assert.ok(frame.morphWeights.jawOpen > 0);

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    mesh.morphTargetDictionary = {
      eyeBlinkLeft: 0,
      eyeBlinkRight: 1,
      jawOpen: 2,
      mouthSmileLeft: 3,
    };
    mesh.morphTargetInfluences = [0, 0, 0, 0];
    const updated = applyMorphTargetsSafe(mesh, frame.morphWeights);
    assert.equal(updated, 4);
    assert.ok(mesh.morphTargetInfluences[0] > 0);
    assert.ok(mesh.morphTargetInfluences[3] > 0.5);
  });

  it('N8AO graphics presets reserve heavy N8AOPass for ultra_rtx while keeping potato/medium/high fast', () => {
    assert.equal(getPresetDefaults('potato').gtao, false);
    assert.equal(getPresetDefaults('medium').gtao, false);
    assert.equal(getPresetDefaults('high').gtao, false);
    assert.equal(getPresetDefaults('ultra_rtx').gtao, true);
  });

  it('planChunkRealisticFoliageAndProps generates valid non-overlapping placements in CBD chunk (0,0)', () => {
    const colliders = [{ minX: -40, maxX: -20, minZ: -40, maxZ: -20, maxY: 30, kind: 'building' as const }];
    const plan = planChunkRealisticFoliageAndProps(0, 0, 0, 0, colliders, false);
    assert.ok(plan.trees.length > 0, 'Expected realistic ez-tree shade trees in CBD chunk');
    assert.ok(plan.props.length > 0, 'Expected Poly Haven street props in CBD chunk');
    for (const t of plan.trees) {
      assert.ok(Number.isFinite(t.lx) && Number.isFinite(t.by) && Number.isFinite(t.lz));
      assert.ok(!(t.lx >= -42 && t.lx <= -18 && t.lz >= -42 && t.lz <= -18), 'Tree should avoid building collider');
    }
    for (const p of plan.props) {
      assert.ok(Number.isFinite(p.lx) && Number.isFinite(p.by) && Number.isFinite(p.lz));
    }
  });

  it('computeCinematicPostFxParams scales bloom day->night and drives boost vignette + chromatic aberration', () => {
    const potato = computeCinematicPostFxParams('potato', 1, 0);
    assert.equal(potato.bloomStrength, 0);

    const highDay = computeCinematicPostFxParams('high', 0, 0);
    const highNight = computeCinematicPostFxParams('high', 1, 0);
    const ultraNight = computeCinematicPostFxParams('ultra_rtx', 1, 0);
    assert.ok(highNight.bloomStrength > highDay.bloomStrength);
    assert.ok(highNight.bloomThreshold < highDay.bloomThreshold);
    assert.ok(ultraNight.bloomStrength > highNight.bloomStrength);
    assert.ok(highNight.saturation > highDay.saturation);
    assert.ok(highDay.saturation > 1.0);
    assert.equal(highDay.chromaticAberration, 0);

    const boosted = computeCinematicPostFxParams('high', 0.5, 1.0);
    assert.ok(boosted.vignetteStrength > highDay.vignetteStrength);
    assert.ok(boosted.chromaticAberration > 0.002);
    // Clamps out-of-range inputs cleanly
    const clamped = computeCinematicPostFxParams('medium', 5, -2);
    assert.equal(clamped.chromaticAberration, 0);
    assert.equal(clamped.bloomStrength, computeCinematicPostFxParams('medium', 1, 0).bloomStrength);
  });

  it('getChunkDetailTier separates hero_core, mid_ring, and backdrop_wilderness by chunk distance', () => {
    assert.equal(getChunkDetailTier(0, 0), 'hero_core');
    assert.equal(getChunkDetailTier(3, -2), 'hero_core');
    assert.equal(getChunkDetailTier(10, 0), 'mid_ring'); // ~4.2 km
    assert.equal(getChunkDetailTier(20, 0), 'backdrop_wilderness'); // ~8.2 km
    assert.equal(getChunkDetailTier(-30, 30), 'backdrop_wilderness');
  });

  it('INTERIOR_GLB_DEFAULTS registers all 19 interior GLB props (5 CC0 Poly Haven + 14 Blender Semi-Stylized) with valid sizing metadata', () => {
    const expectedKeys = [
      'prop_sofa',
      'prop_coffee_table',
      'prop_dining_table',
      'prop_bar_stool',
      'prop_potted_plant',
      'int_bed_luxury',
      'int_kitchen_island',
      'int_tv_console',
      'int_gaming_desk',
      'int_wardrobe',
      'int_slot_machine',
      'int_roulette_table',
      'int_baccarat_table',
      'int_chandelier',
      'int_car_lift',
      'int_tool_cabinet',
      'int_reception_bar',
      'int_gym_treadmill',
      'int_shelf_cooler',
    ] as const;
    assert.equal(Object.keys(INTERIOR_GLB_DEFAULTS).length, expectedKeys.length);
    for (const k of expectedKeys) {
      const def = INTERIOR_GLB_DEFAULTS[k];
      assert.equal(def.key, k);
      assert.ok(def.defaultTargetSize > 0.3 && def.defaultTargetSize < 4.5);
      assert.ok(['height', 'length', 'max'].includes(def.sizeAxis));
    }
  });

  it('harmonizeStylizedObject activates vertexColors, clamps roughness, boosts chroma, configures shadows, and is idempotent', () => {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const vCount = geo.attributes.position.count;
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(vCount * 3).fill(0.9), 3));
    const mat = new THREE.MeshStandardMaterial({ name: 'StuccoWall', color: 0xcc8866, roughness: 0.98 });
    const beforeHsl = { h: 0, s: 0, l: 0 };
    mat.color.getHSL(beforeHsl);
    const mesh = new THREE.Mesh(geo, mat);
    const group = new THREE.Group();
    group.add(mesh);

    const first = harmonizeStylizedObject(group, { role: 'building', heightSpanM: 5 });
    assert.equal(first, 1);
    assert.equal(mat.vertexColors, true);
    assert.ok(mat.roughness <= 0.84, `expected clamped roughness <= 0.84, got ${mat.roughness}`);
    assert.equal(mat.userData.__stylizedHarmonized, true);
    assert.equal(mesh.castShadow, true);
    assert.equal(mesh.receiveShadow, true);
    const afterHsl = { h: 0, s: 0, l: 0 };
    mat.color.getHSL(afterHsl);
    assert.ok(afterHsl.s > beforeHsl.s, 'expected boosted albedo saturation');

    // Second call must be idempotent
    const second = harmonizeStylizedObject(group, { role: 'building' });
    assert.equal(second, 0);
  });

  it('every GLB asset path declared in assetLibrary.ts exists on disk under public/ and is > 1 KB', () => {
    const libPath = path.resolve(process.cwd(), 'src/engine/assetLibrary.ts');
    const src = fs.readFileSync(libPath, 'utf8');
    const matches = [...src.matchAll(/publicAssetUrl\('(assets\/models\/[^']+\.glb)'\)/g)];
    assert.ok(matches.length >= 60, `expected >= 60 GLB URLs, got ${matches.length}`);
    for (const m of matches) {
      const rel = m[1];
      const diskPath = path.resolve(process.cwd(), 'public', rel);
      assert.ok(fs.existsSync(diskPath), `Missing GLB asset on disk: ${rel}`);
      const size = fs.statSync(diskPath).size;
      assert.ok(size > 1024, `GLB asset too small (${size} bytes): ${rel}`);
    }
  });
});
