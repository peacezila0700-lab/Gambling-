import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PlacedFurnitureItem, PlacedFurnitureKind } from '../types/game';
import {
  clampAndValidateFurnitureMove,
  findSafeFurniturePlacement,
  getFurnitureHalfExtents,
  getRoomInteriorBounds,
  isPlacementValid,
} from './interiorPlacement';

describe('interiorPlacement — collision-free Sims furniture placement', () => {
  it('places multiple items inside dorm without overlapping built-in TV/sofa/bed or each other', () => {
    const spec = getRoomInteriorBounds('dorm');
    const kinds: PlacedFurnitureKind[] = ['plant_palm', 'dining_table', 'hidden_safe'];
    const placed: PlacedFurnitureItem[] = [];

    for (let i = 0; i < kinds.length; i++) {
      const kind = kinds[i];
      const pos = findSafeFurniturePlacement('dorm', placed, kind, 0);
      assert.equal(pos.found, true, `Should find non-overlapping placement for ${kind}`);
      assert.equal(
        isPlacementValid(spec, placed, kind, pos.x, pos.z, 0),
        true,
        `Placed ${kind} at (${pos.x}, ${pos.z}) must be valid`
      );
      placed.push({
        id: `test_${i}`,
        kind,
        nameTh: kind,
        x: pos.x,
        z: pos.z,
        rotationDeg: 0,
        costThb: 5000,
      });
    }

    // Verify none of the placed items overlap each other's AABBs
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        const extA = getFurnitureHalfExtents(a.kind, a.rotationDeg);
        const extB = getFurnitureHalfExtents(b.kind, b.rotationDeg);
        const overlapX = a.x - extA.hw < b.x + extB.hw && a.x + extA.hw > b.x - extB.hw;
        const overlapZ = a.z - extA.hd < b.z + extB.hd && a.z + extA.hd > b.z - extB.hd;
        assert.equal(overlapX && overlapZ, false, `${a.kind} and ${b.kind} must not overlap`);
      }
    }
  });

  it('blocks moving furniture into built-in bed or outside walls', () => {
    const pos = findSafeFurniturePlacement('condo', [], 'plant_palm', 0);
    assert.equal(pos.found, true);
    const existing: PlacedFurnitureItem[] = [
      {
        id: 'p1',
        kind: 'plant_palm',
        nameTh: 'Plant',
        x: pos.x,
        z: pos.z,
        rotationDeg: 0,
        costThb: 6500,
      },
    ];

    // Out of bounds move should be rejected and retain original coordinate
    const wallMove = clampAndValidateFurnitureMove('condo', existing, 'p1', 99, 99);
    assert.equal(wallMove.valid, false);
    assert.equal(wallMove.x, pos.x);
    assert.equal(wallMove.z, pos.z);

    // Moving straight into built-in bed corner (-6.2, -4.9) should be rejected
    const bedMove = clampAndValidateFurnitureMove('condo', existing, 'p1', -6.2, -4.9);
    assert.equal(bedMove.valid, false);
  });
});
