import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../state/gameState';
import { computePlayerMoodlets } from './moodletsEngine';

test('computePlayerMoodlets resolves negative survival & tension moodlets with accurate priority', () => {
  const base = createInitialGameState('office_salary');

  const bladderLow = {
    ...base,
    stats: { ...base.stats, bladder: 12 },
  };
  assert.equal(computePlayerMoodlets(bladderLow).dominant, 'embarrassed');

  const hungry = {
    ...base,
    stats: { ...base.stats, hunger: 18, thirst: 80, bladder: 80 },
  };
  assert.equal(computePlayerMoodlets(hungry).dominant, 'uncomfortable');

  const chased = {
    ...base,
    wantedLevel: 2,
    heatLevel: 30,
  };
  const chasedMood = computePlayerMoodlets(chased);
  assert.equal(chasedMood.dominant, 'tense');
  assert.ok(chasedMood.careerPerfMult < 1);
});

test('computePlayerMoodlets rewards focused & balanced state with career/training multipliers > 1', () => {
  const base = createInitialGameState('office_salary');
  const focused = {
    ...base,
    wantedLevel: 0,
    stats: {
      ...base.stats,
      smarts: 82,
      stress: 25,
      tilt: 10,
      hunger: 85,
      thirst: 85,
      bladder: 85,
      hygiene: 85,
      energy: 80,
      looks: 40,
      reputation: 30,
      comfort: 60,
      fitness: 50,
    },
  };
  const res = computePlayerMoodlets(focused);
  assert.equal(res.dominant, 'focused');
  assert.ok(res.careerPerfMult > 1);
  assert.ok(res.trainingMult > 1);

  const neutral = {
    ...base,
    wantedLevel: 0,
    pets: [],
    partner: null,
    stats: {
      ...base.stats,
      smarts: 50,
      stress: 40,
      tilt: 10,
      hunger: 65,
      thirst: 65,
      bladder: 65,
      hygiene: 65,
      comfort: 65,
      energy: 65,
      looks: 45,
      reputation: 45,
      fitness: 50,
      injury: 0,
    },
  };
  const fineMood = computePlayerMoodlets(neutral);
  assert.equal(fineMood.dominant, 'fine');
  assert.equal(fineMood.careerPerfMult, 1.0);
});
