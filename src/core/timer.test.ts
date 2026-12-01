import { expect, test } from 'vitest';
import { dueAlert, formatClock, secondsLeft } from './timer';
import { convertWeight, fromYards, toYards } from './units';

test('seconds left round up and go negative after the end', () => {
  expect(secondsLeft(10_000, 0)).toBe(10);
  expect(secondsLeft(10_000, 9_001)).toBe(1);
  expect(secondsLeft(10_000, 10_000)).toBe(0);
  expect(secondsLeft(10_000, 75_000)).toBe(-65);
  expect([0, 9, 75, 600].map(formatClock)).toEqual(['0:00', '0:09', '1:15', '10:00']);
});

test('alerts fire once, when crossed', () => {
  expect(dueAlert(0, 90_000, 79_900, 80_100)).toBe('warning');
  expect(dueAlert(0, 90_000, 80_100, 80_300)).toBeUndefined();
  expect(dueAlert(0, 90_000, 89_900, 90_100)).toBe('end');
  expect(dueAlert(0, 90_000, 90_100, 90_300)).toBeUndefined();
});

test('no warning for short timers, and no late alerts after a pause', () => {
  expect(dueAlert(0, 8_000, 0, 200)).toBeUndefined();
  expect(dueAlert(0, 90_000, 5_000, 101_000)).toBeUndefined();
});

test('weights convert to loadable steps and yards round trip', () => {
  expect(convertWeight(100, 'lb', 'lb', 5)).toBe(100);
  expect(convertWeight(100, 'lb', 'kg', 2.5)).toBe(45);
  expect(convertWeight(20, 'kg', 'lb', 5)).toBe(45);
  expect(toYards(fromYards(40))).toBe(40);
});
