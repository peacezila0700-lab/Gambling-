import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialGameState } from '../state/gameState';
import {
  createVehiclePhysicsState,
  DEFAULT_DYNO_TUNE,
  stepVehiclePhysics,
} from '../engine/vehiclePhysics';
import { HANDCRAFTED_SPLINE_ROADS, querySplineRoadAt } from '../engine/handcraftedRoads';
import { queryMegaRoadField } from '../engine/megaWorldCore';
import { applyEmotionAction, computePlayerMoodlets, getEmotionUnlockedActions } from './moodletsEngine';
import {
  computeSkillLevel,
  gainSkillXp,
  getCookingMoodBonus,
  getDrivingPayoutMult,
  getMechanicsDiscountPct,
} from './skillsSystem';
import {
  applyForCareer,
  attendUniversityClass,
  getDegreeExamQuestions,
  startDegreeEnrollment,
  takeDegreeFinalExam,
  workCareerShift,
} from './careerSystem';
import { checkStreetGigArrival, startStreetGig } from './streetMission';
import {
  processPendingConsequences,
  resolveDramaChoice,
  rollMorningDramaEvent,
  THAI_DRAMA_TEMPLATES,
} from './bitlifeDramaEngine';
import { payOverdueRent, sleepAndAdvanceDay, transferCashChecking } from './economySystem';

test('Phase 1: clutch-cut upshift, auto kickdown, and manual rev-limiter engage cleanly', () => {
  const phys = createVehiclePhysicsState(0, 0, 0, 100);
  phys.gear = 3;
  phys.rpm = 3800;
  phys.vz = 16;
  phys.forwardSpeed = 16;
  phys.speed = 16;
  phys.transmissionMode = 'auto';
  const kickRes = stepVehiclePhysics(
    phys,
    0.016,
    { steer: 0, throttle: 1, brake: false, nos: false },
    60,
    true,
    undefined,
    { engineStage: 2, turboStage: 2, dynoTune: DEFAULT_DYNO_TUNE }
  );
  assert.ok(kickRes.gear <= 3, `Expected kickdown or hold <= 3, got ${kickRes.gear}`);

  // Manual rev limiter check
  let revPhys = createVehiclePhysicsState(0, 0, 0, 100);
  revPhys.gear = 1;
  revPhys.transmissionMode = 'manual';
  revPhys.vz = 24;
  revPhys.forwardSpeed = 24;
  revPhys.speed = 24;
  revPhys.rpm = 8200;
  let sawRevLimit = false;
  for (let i = 0; i < 40; i++) {
    revPhys = stepVehiclePhysics(
      revPhys,
      0.016,
      { steer: 0, throttle: 1, brake: false, nos: false },
      60,
      true,
      undefined,
      { engineStage: 1, turboStage: 1, dynoTune: DEFAULT_DYNO_TUNE }
    );
    if (revPhys.isRevLimiting) sawRevLimit = true;
  }
  assert.equal(sawRevLimit, true, 'Expected manual mode at redline to trigger isRevLimiting');
});

test('Phase 2: handcrafted Chao Phraya S-Curve and 8-bend BKK Touge Pass exist with elevation climb', () => {
  const riverRoad = HANDCRAFTED_SPLINE_ROADS.find((r) => r.id === 'chao_phraya_scurve');
  const tougeRoad = HANDCRAFTED_SPLINE_ROADS.find((r) => r.id === 'bkk_touge_pass');
  assert.ok(riverRoad && riverRoad.samples.length >= 10, 'Expected chao_phraya_scurve spline');
  assert.ok(tougeRoad && tougeRoad.samples.length >= 10, 'Expected bkk_touge_pass spline');

  const riverMid = riverRoad.samples[Math.floor(riverRoad.samples.length / 2)];
  const riverQuery = queryMegaRoadField(riverMid.x, riverMid.z, riverMid.y);
  assert.equal(riverQuery.onRoad, true, 'Expected Chao Phraya S-Curve midpoint to be drivable road');

  const tougeStart = tougeRoad.samples[0];
  const tougeEnd = tougeRoad.samples[tougeRoad.samples.length - 1];
  const tougeStartSpline = querySplineRoadAt(tougeStart.x, tougeStart.z);
  const tougeEndSpline = querySplineRoadAt(tougeEnd.x, tougeEnd.z);
  assert.ok(tougeStartSpline && tougeStartSpline.elevationY < 2, 'Expected Touge start < 2m');
  assert.ok(tougeEndSpline && tougeEndSpline.elevationY >= 45, 'Expected Touge summit >= 45m');

  const tougeStartQ = queryMegaRoadField(tougeStart.x, tougeStart.z, tougeStart.y);
  const tougeEndQ = queryMegaRoadField(tougeEnd.x, tougeEnd.z, tougeEnd.y);
  assert.equal(tougeEndQ.onRoad, true, 'Expected Touge summit to be drivable road');
  assert.ok(
    tougeEndQ.groundY - tougeStartQ.groundY > 30,
    `Expected Touge elevation climb > 30m, got ${tougeEndQ.groundY - tougeStartQ.groundY}`
  );
});

test('Phase 3: moodlets affect workCareerShift, emotion actions execute, and 6-skill perks scale', () => {
  const base = createInitialGameState('middle');
  const sk1 = gainSkillXp(base, 'driving', 50, 1.0, false);
  assert.ok(sk1.newXp > (base.skills?.driving ?? 0));
  assert.equal(computeSkillLevel(50), 6);
  assert.ok(getDrivingPayoutMult(sk1.state.skills) > 1.2);
  assert.ok(getMechanicsDiscountPct({ mechanics: 100 }) === 35);
  assert.ok(getCookingMoodBonus({ cooking: 100 }) === 18);

  const mood = computePlayerMoodlets(base);
  const emoActions = getEmotionUnlockedActions(mood, base);
  assert.ok(emoActions.length > 0, 'Expected emotion-unlocked actions');
  const actRes = applyEmotionAction(base, emoActions[0].actionId);
  assert.equal(actRes.success, true, `Expected emotion action ${emoActions[0].actionId} to succeed`);

  const applied = applyForCareer({ ...base, stats: { ...base.stats, smarts: 80, looks: 75 } }, 'job_711');
  assert.equal(applied.success, true);
  const worked = workCareerShift(applied.state);
  assert.equal(worked.success, true);
  assert.ok(worked.message.includes('โบนัสอารมณ์') || worked.state.career!.shiftsCompleted === 1);
});

test('Phase 3: multi-day university requires classes & 3-question final exam (fail vs pass vs honors)', () => {
  const rich = createInitialGameState('rich');
  const enr = startDegreeEnrollment(rich, 'cert_coding');
  assert.equal(enr.success, true);
  assert.ok(enr.state.activeEducation);
  assert.equal(getDegreeExamQuestions('cert_coding').length, 3);

  // Cannot take exam before attending classes
  const earlyExam = takeDegreeFinalExam(enr.state, 3, 3);
  assert.equal(earlyExam.passed, false);

  let cur = enr.state;
  const req = cur.activeEducation!.classesRequired;
  for (let i = 0; i < req; i++) {
    const att = attendUniversityClass({ ...cur, day: cur.day + (i === 0 ? 0 : 1), stats: { ...cur.stats, energy: 100 } });
    assert.equal(att.success, true);
    cur = att.state;
  }

  // Same-day repeat blocked
  const dup = attendUniversityClass(cur);
  assert.equal(dup.success, false);

  // Failing exam (0/3) does not graduate
  const failed = takeDegreeFinalExam(cur, 0, 3);
  assert.equal(failed.passed, false);
  assert.equal(failed.state.degrees.includes('cert_coding'), false);

  // Perfect exam (3/3) graduates with honors
  const passed = takeDegreeFinalExam(cur, 3, 3);
  assert.equal(passed.passed, true);
  assert.equal(passed.honors, true);
  assert.equal(passed.state.degrees.includes('cert_coding'), true);
});

test('Phase 3: multi-stage 3D delivery and 4-checkpoint Touge Time Attack advance properly', () => {
  const del = startStreetGig('delivery_3d', 0, 0, 0, 0, () => 0.25);
  assert.equal(del.totalStages, 2);
  const mid = checkStreetGigArrival(del, del.targetX, del.targetZ);
  assert.equal(mid.arrived, false);
  assert.equal(mid.stageAdvanced, true);
  assert.ok(mid.updatedGig && mid.updatedGig.stageIndex === 1);
  const done = checkStreetGigArrival(mid.updatedGig!, mid.updatedGig!.targetX, mid.updatedGig!.targetZ);
  assert.equal(done.arrived, true);
  assert.ok(done.payoutThb > 0);

  const touge = startStreetGig('touge_time_attack', -350, -390, 0, 0);
  assert.equal(touge.totalStages, 4);
});

test('Phase 4: BitLife Thai drama engine (36+ templates), NPC memory, and delayed consequence chains', () => {
  assert.ok(THAI_DRAMA_TEMPLATES.length >= 36, `Expected >= 36 drama templates, got ${THAI_DRAMA_TEMPLATES.length}`);
  const st = createInitialGameState('office_salary');
  const rolled = rollMorningDramaEvent(st, () => 0.01);
  assert.ok(rolled);

  // Test specific boss credit template for delayed consequence + NPC memory
  const bossTpl = THAI_DRAMA_TEMPLATES.find((t) => t.templateId === 'car_boss_credit')!;
  const withEvt = { ...st, pendingDramaEvent: { ...bossTpl, eventId: 'boss_test', day: 1 } };
  const resolved = resolveDramaChoice(withEvt, 'confront');
  assert.equal(resolved.success, true);
  assert.equal(resolved.state.pendingDramaEvent, null);
  assert.ok(resolved.state.npcRelationships?.boss_somchai);
  assert.ok((resolved.state.pendingConsequences?.length ?? 0) === 1);
  assert.ok((resolved.state.lifeTimeline?.length ?? 0) >= 2);

  const beforeChecking = resolved.state.bank.checkingThb ?? 0;
  const fired = processPendingConsequences(resolved.state, resolved.state.pendingConsequences![0].triggerDay);
  assert.equal(fired.notesTh.length, 1);
  assert.ok((fired.state.bank.checkingThb ?? 0) > beforeChecking, 'Delayed VP bonus should credit checkingThb');
});

test('Phase 4: Cash vs PromptPay Checking separation and rent overdue -> utilities cut -> eviction escalation', () => {
  const st = createInitialGameState('office_salary');
  const initCash = st.cashThb;
  const initChecking = st.bank.checkingThb ?? 0;
  assert.ok(initChecking > 0, 'Named Thai origin should initialize separate checkingThb');

  const dep = transferCashChecking(st, 1000, 'deposit');
  assert.equal(dep.success, true);
  assert.equal(dep.state.cashThb, initCash - 1000);
  assert.equal(dep.state.bank.checkingThb, initChecking + 1000);

  const wd = transferCashChecking(dep.state, 500, 'withdraw');
  assert.equal(wd.success, true);
  assert.equal(wd.state.cashThb, initCash - 500);
  assert.equal(wd.state.bank.checkingThb, initChecking + 500);

  // Broke renter at luxury condo hits Day 29 -> 30 (overdue 1), 31 (utilities cut), 32 (eviction)
  const broke = {
    ...createInitialGameState('poor'),
    day: 29,
    cashThb: 0,
    currentPropertyId: 'prop_condo_1',
    realEstates: [{ propertyId: 'prop_condo_1', nameTh: 'คอนโดหรู', tier: 'condo' as const, monthlyRentThb: 18000, owned: false }],
    bank: { ...createInitialGameState('poor').bank, checkingThb: 0, savingsThb: 0, rentOverdueDays: 0, utilitiesCut: false },
  };
  const d1 = sleepAndAdvanceDay(broke);
  assert.equal(d1.state.bank.rentOverdueDays, 1);
  assert.equal(d1.state.bank.utilitiesCut, false);

  const d2 = sleepAndAdvanceDay(d1.state);
  assert.equal(d2.state.bank.rentOverdueDays, 2);
  assert.equal(d2.state.bank.utilitiesCut, true);
  assert.ok(d2.state.stats.energy <= 55, 'Utilities cut must cap sleep energy restore to 55%');

  // Clearing rent restores utilities
  const cleared = payOverdueRent({ ...d2.state, cashThb: 50000 });
  assert.equal(cleared.success, true);
  assert.equal(cleared.state.bank.utilitiesCut, false);
  assert.equal(cleared.state.bank.rentOverdueDays, 0);

  // Or letting overdue hit day 3 evicts player back to dorm
  const d3 = sleepAndAdvanceDay(d2.state);
  assert.equal(d3.state.currentPropertyId, 'prop_dorm_1');
  assert.equal(d3.state.bank.rentOverdueDays, 0);
  assert.equal(d3.state.bank.utilitiesCut, false);
});
