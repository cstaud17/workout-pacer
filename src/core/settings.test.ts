import { expect, test } from 'vitest';
import { changeUnits, DEFAULT_SETTINGS, formatLastBackup, parseWeightStep, withDefaults } from './settings';
import type { Settings } from './types';

test('missing rows and missing fields get defaults', () => {
  expect(withDefaults(undefined)).toEqual(DEFAULT_SETTINGS);
  expect(withDefaults({ id: 'settings', units: 'kg' } as Settings)).toMatchObject({ units: 'kg', sound: true });
});

test('changing units picks a matching step', () => {
  expect(changeUnits('kg')).toEqual({ units: 'kg', weightStep: 2.5 });
  expect(changeUnits('lb')).toEqual({ units: 'lb', weightStep: 5 });
});

test('weight step accepts sensible numbers only', () => {
  expect(['5', '2.5', '.25', '100', '0', '', '101', '1e1', '-5', '1.255'].map(parseWeightStep)).toEqual([
    5, 2.5, 0.25, 100, undefined, undefined, undefined, undefined, undefined, undefined,
  ]);
});

test('describes the last backup', () => {
  const day = 86_400_000;
  expect(formatLastBackup(undefined, 0)).toBe('No backup yet');
  expect(formatLastBackup(0, day - 1)).toBe('Last backup: within the last day');
  expect(formatLastBackup(0, day)).toBe('Last backup: 1 day ago');
  expect(formatLastBackup(0, day * 9)).toBe('Last backup: 9 days ago');
});
