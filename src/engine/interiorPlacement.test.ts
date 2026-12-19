import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PlacedFurnitureItem, PlacedFurnitureKind, PropertyTier } from '../types/game';
import {
  clampAndValidateFurnitureMove,
  computeHomeInteriorLayout,
  findSafeFurniturePlacement,
  getFurnitureHalfExtents,
  getRoomInteriorBounds,
  isPlacementValid,
} from './interiorPlacement';

const ALL_PROPERTY_TIERS: PropertyTier[] = ['dorm', 'apartment', 'condo', 'luxury_condo', 'villa', 'mansion'];

describe('interiorPlacement — collision-free Sims furniture & home interior layouts', () => {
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

    const wallMove = clampAndValidateFurnitureMove('condo', existing, 'p1', 99, 99);
    assert.equal(wallMove.valid, false);
    assert.equal(wallMove.x, pos.x);
    assert.equal(wallMove.z, pos.z);

    const bedMove = clampAndValidateFurnitureMove('condo', existing, 'p1', -6.2, -4.9);
    assert.equal(bedMove.valid, false);
  });

  it('ensures zero static collider overlap, unobstructed spawn/door, and valid 2-story bounds across all 6 tiers', () => {
    for (const tier of ALL_PROPERTY_TIERS) {
      const layout = computeHomeInteriorLayout(tier);
      const { staticColliders, roomW, roomD, wallH, spawnX, spawnZ, doorX, doorZ, stairBounds, upperFloorBounds } = layout;

      // 1. All static colliders strictly inside room walls and zero pairwise overlap
      for (let i = 0; i < staticColliders.length; i++) {
        const a = staticColliders[i];
        assert.ok(a.minX >= -roomW / 2 && a.maxX <= roomW / 2, `${tier} ${a.label} out of X room bounds`);
        assert.ok(a.minZ >= -roomD / 2 && a.maxZ <= roomD / 2, `${tier} ${a.label} out of Z room bounds`);

        for (let j = i + 1; j < staticColliders.length; j++) {
          const b = staticColliders[j];
          const ox = a.minX < b.maxX && a.maxX > b.minX;
          const oz = a.minZ < b.maxZ && a.maxZ > b.minZ;
          assert.equal(ox && oz, false, `${tier}: static colliders "${a.label}" and "${b.label}" must not overlap`);
        }

        // Spawn and front exit door must never overlap any static collider
        const spawnHit =
          spawnX + 0.45 > a.minX && spawnX - 0.45 < a.maxX && spawnZ + 0.45 > a.minZ && spawnZ - 0.45 < a.maxZ;
        assert.equal(spawnHit, false, `${tier}: spawn (${spawnX},${spawnZ}) blocked by "${a.label}"`);

        const doorHit =
          doorX + 0.5 > a.minX && doorX - 0.5 < a.maxX && doorZ - 0.5 > a.minZ && doorZ - 1.0 < a.maxZ;
        assert.equal(doorHit, false, `${tier}: exit door blocked by "${a.label}"`);
      }

      // 2. Two-story tiers have adequate headroom and stairs clear of all ground colliders & bathroom
      if (layout.hasSecondFloor) {
        if (!stairBounds || !upperFloorBounds) {
          assert.fail(`${tier} must define stairBounds and upperFloorBounds`);
        }
        assert.ok(wallH >= 5.2, `${tier} 2-story wallH (${wallH}) must provide >= 5.2m headroom`);
        assert.ok(stairBounds.maxZ < stairBounds.stairStartZ + 0.01);
        for (const c of staticColliders) {
          const stairOverlapX: boolean = stairBounds.minX < c.maxX && stairBounds.maxX > c.minX;
          const stairOverlapZ: boolean = stairBounds.minZ < c.maxZ && stairBounds.maxZ > c.minZ;
          assert.equal(stairOverlapX && stairOverlapZ, false, `${tier}: staircase overlaps "${c.label}"`);
        }
      } else {
        assert.equal(stairBounds, null);
        assert.equal(upperFloorBounds, null);
      }
    }
  });

  it('rotates furniture hotspot offsets accurately for 0, 90, 180, and 270 degrees', async () => {
    const { rotateLocalOffset } = await import('./interiorPlacement');

    const r0 = rotateLocalOffset(0, 1, 0);
    assert.deepEqual(r0, { x: 0, z: 1 });

    const r90 = rotateLocalOffset(0, 1, 90);
    assert.deepEqual(r90, { x: 1, z: 0 });

    const r180 = rotateLocalOffset(0, 1, 180);
    assert.deepEqual(r180, { x: 0, z: -1 });

    const r270 = rotateLocalOffset(0, 1, 270);
    assert.deepEqual(r270, { x: -1, z: 0 });
  });

  it('walks smoothly up stairs onto a spacious 2nd floor without dropping back to ground', async () => {
    const { getHomeInteriorFloorHeight } = await import('./interiorPlacement');
    for (const tier of ['apartment', 'villa', 'mansion'] as const) {
      const layout = computeHomeInteriorLayout(tier);
      assert.ok(layout.stairBounds && layout.upperFloorBounds);
      const sb = layout.stairBounds!;
      const ub = layout.upperFloorBounds!;

      let y = 0;
      for (let z = sb.stairStartZ; z >= ub.upperCenterZ; z -= 0.25) {
        const nextY = getHomeInteriorFloorHeight(layout, sb.stairX, z, y);
        assert.ok(nextY >= y - 0.001, `${tier} stair height dropped unexpectedly at z=${z}`);
        y = nextY;
      }
      assert.equal(y, ub.topY, `${tier} stair climb must reach 2nd floor topY (${ub.topY}m)`);
      assert.ok(ub.upperW >= 9.0 && ub.upperD >= 5.0, `${tier} upper floor must be a real spacious story`);
    }
  });

  it('supports placing and rotating movable wall_partition and door_partition room dividers', () => {
    const ext0 = getFurnitureHalfExtents('wall_partition', 0);
    const ext90 = getFurnitureHalfExtents('wall_partition', 90);
    assert.ok(ext0.hw > ext0.hd, '0-deg wall partition should span wider along X');
    assert.equal(ext90.hw, ext0.hd);
    assert.equal(ext90.hd, ext0.hw);

    const wallPos = findSafeFurniturePlacement('condo', [], 'wall_partition', 0);
    assert.equal(wallPos.found, true);
    const doorPos = findSafeFurniturePlacement(
      'condo',
      [{ id: 'w1', kind: 'wall_partition', nameTh: 'Wall', x: wallPos.x, z: wallPos.z, rotationDeg: 0, costThb: 8500 }],
      'door_partition',
      90
    );
    assert.equal(doorPos.found, true);
  });
});

