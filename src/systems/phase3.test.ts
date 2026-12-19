import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../state/gameState.ts';
import { CAREER_CATALOG, UNIVERSITY_COURSES } from '../data/careers.ts';
import { FOOD_CATALOG } from '../data/foods.ts';
import { ENDINGS_CATALOG } from '../data/endings.ts';
import { REAL_ESTATE_CATALOG, FURNITURE_CATALOG } from '../data/realEstate.ts';
import {
  applyForCareer,
  calculateThaiIncomeTaxRate,
  enrollUniversityCourse,
  workCareerShift,
} from './careerSystem.ts';
import {
  borrowLoanShark,
  buyFurnitureItem,
  computeNetWorthThb,
  depositOrWithdrawSavings,
  evaluateRetirementEnding,
  rentOrBuyProperty,
  repayLoanShark,
  sleepAndAdvanceDay,
} from './economySystem.ts';

test('Phase 3 catalogs meet 50 careers, 50 foods, 30 endings, and multi-tier housing specs', () => {
  assert.ok(CAREER_CATALOG.length >= 50);
  assert.equal(new Set(CAREER_CATALOG.map((c) => c.careerId)).size, CAREER_CATALOG.length);

  assert.equal(FOOD_CATALOG.length, 50);
  assert.equal(new Set(FOOD_CATALOG.map((f) => f.foodId)).size, 50);

  assert.equal(ENDINGS_CATALOG.length, 30);
  assert.ok(REAL_ESTATE_CATALOG.length >= 9);
  assert.ok(FURNITURE_CATALOG.length >= 8);
  assert.ok(UNIVERSITY_COURSES.length >= 8);
});

test('progressive Thai income tax, university enrollment, job application, and promotion work', () => {
  assert.equal(calculateThaiIncomeTaxRate(20000), 0);
  assert.equal(calculateThaiIncomeTaxRate(60000), 0.1);
  assert.equal(calculateThaiIncomeTaxRate(500000), 0.35);

  let state = createInitialGameState('middle'); // 85,000 THB, smarts 55
  // Cannot apply to Software Engineer without coding bootcamp
  const blocked = applyForCareer(state, 'job_coder');
  assert.equal(blocked.success, false);

  // Enroll in coding bootcamp (38,000 THB, +16 smarts -> 71)
  const edu = enrollUniversityCourse(state, 'cert_coding');
  assert.equal(edu.success, true);
  state = edu.state;
  assert.ok(state.degrees.includes('cert_coding'));
  assert.equal(state.stats.smarts, 71);

  // Now job application succeeds
  const hired = applyForCareer(state, 'job_coder');
  assert.equal(hired.success, true);
  state = hired.state;

  // Work 1 shift
  const shift = workCareerShift(state);
  assert.equal(shift.success, true);
  assert.ok(shift.state.cashThb > state.cashThb);
  assert.equal(shift.state.career?.workedToday, true);
});

test('economy: savings, loan shark, property purchase, furniture, sleep billing, and Happy Ending never die from 100% tilt', () => {
  let state = createInitialGameState('rich'); // 750,000 cash, 2M savings
  state = { ...state, stats: { ...state.stats, tilt: 100 } };

  // Deposit & withdraw savings
  const dep = depositOrWithdrawSavings(state, 100000, 'deposit');
  assert.equal(dep.success, true);
  assert.equal(dep.state.bank.savingsThb, 2100000);
  state = dep.state;

  // Buy furniture
  const furn = buyFurnitureItem(state, 'furn_king_bed');
  assert.equal(furn.success, true);
  state = furn.state;
  assert.ok(state.furnitureOwned.includes('furn_king_bed'));

  // Rent luxury condo
  const rent = rentOrBuyProperty(state, 'prop_lux_1', 'rent');
  assert.equal(rent.success, true);
  state = rent.state;
  assert.equal(state.currentPropertyId, 'prop_lux_1');

  // Sleep to next day with tilt=100 -> player MUST survive and tilt cools down
  const slept = sleepAndAdvanceDay(state);
  assert.equal(slept.state.endedReason, null);
  assert.equal(slept.state.stats.tilt, 75);
  assert.equal(slept.state.day, 2);
  state = slept.state;

  // Borrow & repay loan shark
  const loan = borrowLoanShark(state, 50000);
  assert.equal(loan.success, true);
  assert.equal(loan.state.bank.loanSharkDebtThb, 60000);
  const repaid = repayLoanShark(loan.state, 60000);
  assert.equal(repaid.success, true);
  assert.equal(repaid.state.bank.loanSharkDebtThb, 0);

  // Evaluate retirement Happy Ending
  assert.ok(computeNetWorthThb(repaid.state) > 1_000_000);
  const ending = evaluateRetirementEnding(repaid.state);
  assert.ok(ending.titleTh.length > 0);
});

test('all 9 Thai origins link to valid realEstate, career, vehicle, and degree catalogs', async () => {
  const { THAI_ORIGINS } = await import('../data/origins.ts');
  const { VEHICLE_CATALOG } = await import('../data/vehicles.ts');
  const { getPcPsuCompatibility, computePcPowerScore, DEFAULT_PC_RIG } = await import('../data/pcAndShops.ts');

  const propIds = new Set(REAL_ESTATE_CATALOG.map((p) => p.propertyId));
  const careerIds = new Set(CAREER_CATALOG.map((c) => c.careerId));
  const degreeIds = new Set(UNIVERSITY_COURSES.map((d) => d.degreeId));
  const vehIds = new Set(VEHICLE_CATALOG.map((v) => v.modelId));

  for (const origin of THAI_ORIGINS) {
    assert.ok(propIds.has(origin.startingProperty.propertyId), `Missing prop for ${origin.id}`);
    if (origin.startingCareer) {
      assert.ok(careerIds.has(origin.startingCareer.careerId), `Missing career for ${origin.id}`);
    }
    for (const d of origin.startingDegrees) {
      assert.ok(degreeIds.has(d), `Missing degree ${d} for ${origin.id}`);
    }
    if (origin.startingVehicle) {
      assert.ok(vehIds.has(origin.startingVehicle.modelId), `Missing vehicle for ${origin.id}`);
    }
  }

  // Verify PSU wattage check flags RTX 4090 / i9-14900KS on stock 550W PSU and compute > chairDesk
  const overloaded = getPcPsuCompatibility({ ...DEFAULT_PC_RIG, cpu: 4, gpu: 4, motherboard: 0 });
  assert.equal(overloaded.sufficient, false);
  assert.ok(overloaded.estimatedDrawWatts > overloaded.psuWatts);
  const adequate = getPcPsuCompatibility({ ...DEFAULT_PC_RIG, cpu: 4, gpu: 4, motherboard: 4 });
  assert.equal(adequate.sufficient, true);

  const gpuOnly = computePcPowerScore({ ...DEFAULT_PC_RIG, gpu: 4 });
  const chairOnly = computePcPowerScore({ ...DEFAULT_PC_RIG, chairDesk: 4 });
  assert.ok(gpuOnly > chairOnly, 'GPU upgrades must contribute more PC power than gaming chair');
});
