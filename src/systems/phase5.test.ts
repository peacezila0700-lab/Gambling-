import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../state/gameState.ts';
import { PHONE_CATALOG, getPhoneById } from '../data/phones.ts';
import {
  adoptPet,
  buyOrEquipSmartphone,
  CAR_PAINT_PALETTE,
  DATING_CANDIDATES,
  goOnPartnerDate,
  proposeMarriage,
  repaintActiveVehicle,
  resolveSmsMessage,
  startDatingPartner,
  tuneActiveVehicle,
} from './socialSystem.ts';

test('Phase 5 smartphone catalog provides 100 unique realistic models', () => {
  assert.equal(PHONE_CATALOG.length, 100);
  assert.equal(new Set(PHONE_CATALOG.map((p) => p.phoneId)).size, 100);
  const flagship = getPhoneById('phone_iphone_17_pm');
  assert.ok(flagship.priceThb >= 60000);
  assert.ok(flagship.looksBonus >= 15);
});

test('Phase 5 romance flow: dating, affection climb, marriage with prenup, and pet adoption', () => {
  let state = createInitialGameState('rich'); // 750,000 THB, looks 75%
  const match = startDatingPartner(state, DATING_CANDIDATES[0].candidateId);
  assert.equal(match.success, true);
  assert.ok(match.state.partner);
  state = match.state;

  // Go on 2 rooftop dates to cross 75% affection
  const d1 = goOnPartnerDate(state, 'rooftop');
  assert.equal(d1.success, true);
  const d2 = goOnPartnerDate(d1.state, 'yacht');
  assert.equal(d2.success, true);
  assert.ok((d2.state.partner?.affection ?? 0) >= 75);

  // Propose marriage with prenup
  const wed = proposeMarriage(d2.state, true);
  assert.equal(wed.success, true);
  assert.equal(wed.state.partner?.married, true);
  assert.equal(wed.state.partner?.hasPrenup, true);

  // Adopt a Corgi
  const pet = adoptPet(wed.state, 'pet_corgi');
  assert.equal(pet.success, true);
  assert.ok(pet.state.pets.includes('pet_corgi'));
});

test('Phase 5 Thai SMS scams vs opportunities, 100-phone upgrade, and GTA Pay & Spray car tuning', () => {
  let state = createInitialGameState('middle'); // 85,000 THB

  // 1. Decline scam SMS -> +3 smarts, no cash lost
  const scamSms = state.smsInbox.find((m) => m.kind === 'scam')!;
  const blocked = resolveSmsMessage(state, scamSms.smsId, 'decline');
  assert.equal(blocked.success, true);
  assert.equal(blocked.state.cashThb, 85000);
  assert.equal(blocked.state.stats.smarts, state.stats.smarts + 3);
  state = blocked.state;

  // 2. Accept opportunity SMS -> earns cash
  const oppSms = state.smsInbox.find((m) => m.kind === 'opportunity')!;
  const earned = resolveSmsMessage(state, oppSms.smsId, 'accept');
  assert.equal(earned.success, true);
  assert.ok(earned.state.cashThb > 85000);
  state = earned.state;

  // 3. Buy flagship smartphone -> updates activePhoneId & boosts looks
  const buyPhone = buyOrEquipSmartphone(state, 'phone_iphone_16');
  assert.equal(buyPhone.success, true);
  assert.equal(buyPhone.state.activePhoneId, 'phone_iphone_16');
  assert.ok(buyPhone.state.phonesOwned.includes('phone_iphone_16'));
  state = buyPhone.state;

  // 4. Tune engine stage + repaint car clears police wanted stars & heat
  state = { ...state, wantedLevel: 3, heatLevel: 72 };
  const tuned = tuneActiveVehicle(state, 'engine');
  assert.equal(tuned.success, true);
  assert.ok((tuned.newTopSpeed ?? 0) > state.vehicles[0].topSpeed);

  const paint = CAR_PAINT_PALETTE[0];
  const painted = repaintActiveVehicle(tuned.state, paint.hex, paint.nameTh, paint.priceThb);
  assert.equal(painted.success, true);
  assert.equal(painted.state.vehicles[0].colorHex, paint.hex);
  assert.equal(painted.state.wantedLevel, 0);
  assert.equal(painted.state.heatLevel, 0);
});
