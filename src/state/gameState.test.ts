import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGameMinute,
  buyAndEatFood,
  createInitialGameState,
  fastTravelToZone,
  loadGameState,
  STORAGE_KEY,
  transact,
} from './gameState.ts';

function installMockLocalStorage() {
  const store = new Map<string, string>();
  const mockStorage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => store.delete(key),
    setItem: (key: string, value: string) => store.set(key, value),
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  return store;
}

test('transact enforces integer THB math and blocks NaN/Infinity/excessive debt', () => {
  installMockLocalStorage();
  const initial = createInitialGameState('middle'); // 85,000 THB, credit limit 50,000

  const nanRes = transact(initial, Number.NaN, 'bad');
  assert.equal(nanRes.success, false);
  assert.equal(nanRes.state.cashThb, 85000);

  const infRes = transact(initial, Number.POSITIVE_INFINITY, 'bad');
  assert.equal(infRes.success, false);
  assert.equal(infRes.state.cashThb, 85000);

  // Fractional amounts are truncated to whole THB integers
  const creditRes = transact(initial, 1234.99, 'โบนัส');
  assert.equal(creditRes.success, true);
  assert.equal(creditRes.state.cashThb, 86234);
  assert.equal(creditRes.state.bank.balanceThb, 86234);

  // Exceeding cash + credit limit (86234 + 50000 = 136234) is rejected
  const overLimit = transact(creditRes.state, -150000, 'เกินวงเงิน');
  assert.equal(overLimit.success, false);
  assert.equal(overLimit.state.cashThb, 86234);

  // Within credit limit succeeds
  const withinLimit = transact(creditRes.state, -100000, 'ซื้อของ');
  assert.equal(withinLimit.success, true);
  assert.equal(withinLimit.state.cashThb, -13766);
});

test('localStorage persistence & schema version guard work cleanly', () => {
  const store = installMockLocalStorage();
  const s1 = createInitialGameState('rich');
  const res = transact(s1, -50000, 'ค่าอาหารโอมากาเสะ');
  assert.equal(res.success, true);

  const reloaded = loadGameState();
  assert.equal(reloaded.cashThb, 700000);
  assert.equal(reloaded.origin, 'rich');

  // Corrupt or outdated schema version falls back safely
  store.set(STORAGE_KEY, JSON.stringify({ version: 999, cashThb: 99999999 }));
  const guarded = loadGameState();
  assert.equal(guarded.version, 1);
  assert.equal(guarded.cashThb, 85000);
});

test('advanceGameMinute rolls over hours and days at 1 real min = 1 game hour', () => {
  let state = createInitialGameState('middle');
  state = { ...state, day: 1, hour: 23, minute: 59 };
  const next = advanceGameMinute(state);
  assert.equal(next.day, 2);
  assert.equal(next.hour, 0);
  assert.equal(next.minute, 0);
});

test('buyAndEatFood deducts THB and restores hunger/energy', () => {
  installMockLocalStorage();
  const state = createInitialGameState('middle');
  const lowHunger = { ...state, stats: { ...state.stats, hunger: 30, energy: 40 } };
  const res = buyAndEatFood(lowHunger, 'food_mookata'); // 299 THB, +88 hunger, +26 energy
  assert.equal(res.success, true);
  assert.equal(res.state.cashThb, 85000 - 299);
  assert.equal(res.state.stats.hunger, 100);
  assert.equal(res.state.stats.energy, 66);
});

test('transact synchronizes overdraft into creditDebtThb and repays overdraft on deposit', () => {
  installMockLocalStorage();
  const initial = createInitialGameState('middle'); // 85,000 cash, 0 creditDebtThb
  const spend = transact(initial, -100000, 'Overdraft');
  assert.equal(spend.success, true);
  assert.equal(spend.state.cashThb, -15000);
  assert.equal(spend.state.bank.creditDebtThb, 15000);

  const deposit = transact(spend.state, 20000, 'Income');
  assert.equal(deposit.success, true);
  assert.equal(deposit.state.cashThb, 5000);
  assert.equal(deposit.state.bank.creditDebtThb, 0);
});

test('buyAndEatFood distinguishes solid food vs drinks for thirstRestore', () => {
  installMockLocalStorage();
  const state = createInitialGameState('middle');
  const thirsty = { ...state, stats: { ...state.stats, hunger: 30, thirst: 20, energy: 40 } };

  const solid = buyAndEatFood(thirsty, 'food_krapao');
  assert.equal(solid.success, true);
  assert.equal(solid.state.stats.hunger, 82);
  assert.equal(solid.state.stats.thirst, 20);

  const drink = buyAndEatFood(thirsty, 'drink_water');
  assert.equal(drink.success, true);
  assert.equal(drink.state.stats.thirst, 85);
  assert.equal(drink.state.stats.hunger, 32);
});

test('fastTravelToZone updates zone and charges BTS fare when affordable', () => {
  installMockLocalStorage();
  const state = createInitialGameState('middle');
  const res = fastTravelToZone(state, 'beach');
  assert.equal(res.success, true);
  assert.equal(res.state.zone, 'beach');
  assert.equal(res.farePaid, 45);
  assert.equal(res.state.cashThb, 85000 - 45);
});
