import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDistrictEconomicPulse,
  computeWorkplaceShiftBonus,
  isPlayerAtWorkplace,
  isWithinShiftHours,
  resolveCareerWorkplace,
  resolvePartnerAppearance,
  resolvePetVisualSpec,
  stepPartnerCompanion,
  stepPetCompanion,
  WORKPLACE_LOCATIONS,
} from './worldIntegration';

test('Phase E1: careers map to real 3D workplace locations with schedules and attendance bonuses', () => {
  const office = resolveCareerWorkplace('job_coder');
  assert.equal(office.category, 'office');
  assert.equal(office.interiorKind, 'office_floor');

  const chef = resolveCareerWorkplace('job_chef_omakase');
  assert.equal(chef.category, 'restaurant');
  assert.equal(chef.interiorKind, 'restaurant_interior');

  const doctor = resolveCareerWorkplace('job_doctor');
  assert.equal(doctor.category, 'hospital');
  assert.equal(doctor.interiorKind, 'hospital_lobby');

  const retail = resolveCareerWorkplace('job_711');
  assert.equal(retail.category, 'retail');
  assert.equal(retail.interiorKind, 'shop_interior');

  const atOffice = isPlayerAtWorkplace('job_coder', office.x + 5, office.z - 5);
  assert.equal(atOffice.atWorkplace, true);

  const farFromOffice = isPlayerAtWorkplace('job_coder', office.x + 500, office.z + 500);
  assert.equal(farFromOffice.atWorkplace, false);

  assert.equal(isWithinShiftHours(office, 11), true);
  assert.equal(isWithinShiftHours(office, 2), false);

  const onTimeBonus = computeWorkplaceShiftBonus(true, true);
  assert.equal(onTimeBonus.payMultiplier, 1.15);
  assert.equal(onTimeBonus.bonusPerf, 5);

  const remote = computeWorkplaceShiftBonus(false, true);
  assert.equal(remote.payMultiplier, 1.0);
  assert.ok(WORKPLACE_LOCATIONS.length >= 8);
});

test('Phase E2: dating candidates resolve to 3D partner appearances and follow/wave cleanly', () => {
  const mint = resolvePartnerAppearance('cand_mint');
  assert.ok(mint);
  assert.equal(mint.hangoutLabelTh, 'คาเฟ่อารีย์');

  const chloe = resolvePartnerAppearance('cand_chloe');
  assert.ok(chloe);
  assert.notEqual(chloe.shirtHex, mint.shirtHex);

  assert.equal(resolvePartnerAppearance('unknown_id'), null);

  // Partner moves toward distant player
  const follow = stepPartnerCompanion(0, 0, 0, 12, 0, 0.2, 1.65, 60);
  assert.ok(follow.x > 0);
  assert.equal(follow.clip, 'run');
  assert.equal(follow.teleported, false);

  // Partner waves when close with high affection
  const closeWave = stepPartnerCompanion(1.65, -0.8, 0, 0, 0, 0.1, 1.65, 85);
  assert.equal(closeWave.clip, 'wave');
  assert.equal(closeWave.speed, 0);

  // Safety teleport only on extreme separation (>45m)
  const warp = stepPartnerCompanion(0, 0, 0, 100, 0, 0.1, 1.65, 50);
  assert.equal(warp.teleported, true);
});

test('Phase E3: pet catalog entries resolve to 3D visual specs and follow owner safely', () => {
  const cat = resolvePetVisualSpec('pet_thai_cat');
  const corgi = resolvePetVisualSpec('pet_corgi');
  const shiba = resolvePetVisualSpec('pet_shiba');
  const bengal = resolvePetVisualSpec('pet_bengal');

  assert.equal(cat?.species, 'cat');
  assert.equal(corgi?.species, 'dog');
  assert.equal(shiba?.species, 'dog');
  assert.equal(bengal?.species, 'cat');
  assert.ok((corgi?.legLength ?? 1) < (shiba?.legLength ?? 0));
  assert.equal(resolvePetVisualSpec('nonexistent_pet'), null);

  const follow = stepPetCompanion(0, 0, 0, 8, 8, 0.2, 0, 6.2);
  assert.ok(Math.hypot(follow.x, follow.z) > 0);
  assert.equal(follow.teleported, false);

  const warp = stepPetCompanion(0, 0, 0, 90, 0, 0.1, 0, 6.2);
  assert.equal(warp.teleported, true);
});

test('Phase E5: district economic pulse reads existing GameState with simulated disclaimer', () => {
  const pulse = computeDistrictEconomicPulse({
    cashThb: 50000,
    bank: {
      balanceThb: 150000,
      savingsThb: 200000,
      creditLimitThb: 50000,
      creditDebtThb: 0,
      loanSharkDebtThb: 0,
      loanSharkDaysOverdue: 0,
    },
    realEstates: [
      { propertyId: 'prop_condo_1', nameTh: 'คอนโด', tier: 'condo', monthlyRentThb: 18500, owned: true },
      { propertyId: 'prop_dorm_1', nameTh: 'หอพัก', tier: 'dorm', monthlyRentThb: 3500, owned: false },
    ],
    businessesOwned: [
      { businessId: 'biz_cafe', nameTh: 'คาเฟ่', dailyRevenueThb: 4000, dailyUpkeepThb: 1200, level: 1 },
    ],
    playerShops: [],
    ledger: {
      totalEarnedThb: 100000,
      totalTaxPaidThb: 4500,
      totalRentPaidThb: 18500,
      daysWorked: 5,
      peakNetWorthThb: 450000,
    },
  });

  assert.equal(pulse.netLiquidThb, 400000);
  assert.equal(pulse.ownedPropertyCount, 1);
  assert.equal(pulse.ownedBusinessCount, 1);
  assert.equal(pulse.dailyBusinessRevenueThb, 4000);
  assert.equal(pulse.taxPaidThb, 4500);
  assert.equal(pulse.isSimulated, true);
  assert.ok(pulse.cbdVibrancy >= 0.6 && pulse.cbdVibrancy <= 1.35);
  assert.ok(pulse.disclaimerTh.includes('จำลอง'));
});
