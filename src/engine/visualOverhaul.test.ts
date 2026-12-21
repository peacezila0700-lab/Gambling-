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
import { getPresetDefaults } from './rtxPipeline';
import { planChunkRealisticFoliageAndProps } from './realisticFoliageAndProps';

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
});
