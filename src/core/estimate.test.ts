import { expect, test } from 'vitest';
import { estimateSec, formatEstimate } from './estimate';

test('counts work, rest between sets and transitions', () => {
  const reps = { sets: 3, repMin: 8, repMax: 12, restSec: 90 };
  expect(estimateSec([reps])).toBe(3 * 40 + 2 * 90);
  expect(estimateSec([reps, reps])).toBe(2 * 300 + 60);
  expect(estimateSec([{ ...reps, perSide: true }])).toBe(3 * 80 + 180);
});

test('timers come first, then distance, then reps, then a default', () => {
  const base = { sets: 1, restSec: 90 };
  expect(estimateSec([{ ...base, workSec: 30, repMin: 10, repMax: 10 }])).toBe(30);
  expect(estimateSec([{ ...base, distance: 36 }])).toBe(36);
  expect(estimateSec([base])).toBe(40);
  expect(estimateSec([])).toBe(0);
});

test('formats whole minutes', () => {
  expect(formatEstimate([{ sets: 3, repMin: 8, repMax: 12, restSec: 90 }])).toBe('about 5 min');
  expect(formatEstimate([])).toBe('about 1 min');
});

test('a superset rests once per round', () => {
  const a = { sets: 3, workSec: 30, restSec: 0, supersetGroup: 'g' };
  const b = { sets: 3, workSec: 30, restSec: 90, supersetGroup: 'g' };
  expect(estimateSec([a, b])).toBe(6 * 30 + 2 * 90);
});
