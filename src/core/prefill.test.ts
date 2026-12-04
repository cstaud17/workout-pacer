import { expect, test } from 'vitest';
import { formatSet, lastReminder, lastSessionLogs, prefill } from './prefill';
import type { SetLog, TemplateItem } from './types';

const log = (over: Partial<SetLog>): SetLog => ({
  id: 'l', sessionId: 'old', exerciseId: 'e', itemId: 'i', setIndex: 0, type: 'working', completedAt: 1, ...over,
});
const item: TemplateItem = { id: 'i', exerciseId: 'e', sets: 3, repMin: 8, repMax: 10, restSec: 60, priority: 'core' };
const base: Parameters<typeof prefill>[0] = {
  history: [], today: [], item, setIndex: 1, tracking: 'weight_reps', units: 'lb', weightStep: 5,
};

test('prefers last session, then the previous set today, then the target', () => {
  const today = [log({ sessionId: 'now', weight: 90, weightUnit: 'lb', reps: 9, completedAt: 50 })];
  const history = [
    log({ setIndex: 1, weight: 100, weightUnit: 'lb', reps: 7, completedAt: 10 }),
    log({ sessionId: 'older', setIndex: 1, weight: 60, weightUnit: 'lb', reps: 5, completedAt: 5 }),
  ];
  expect(prefill({ ...base, history, today })).toEqual({ weight: 100, reps: 7 });
  expect(prefill({ ...base, history, today, setIndex: 2 })).toEqual({ weight: 90, reps: 9 });
  expect(prefill(base)).toEqual({ reps: 8 });
});

test('converts a weight logged in the other unit', () => {
  const history = [log({ setIndex: 1, weight: 20, weightUnit: 'kg', reps: 7 })];
  expect(prefill({ ...base, history }).weight).toBe(45);
});

test('only fills what the tracking type uses', () => {
  const full = log({ setIndex: 1, weight: 50, weightUnit: 'lb', reps: 5, durationSec: 30, distance: 36 });
  const fill = (tracking: 'reps' | 'time' | 'distance_time') => prefill({ ...base, history: [full], tracking });
  expect(fill('reps')).toEqual({ reps: 5 });
  expect(fill('time')).toEqual({ weight: 50, durationSec: 30 });
  expect(fill('distance_time')).toEqual({ weight: 50, durationSec: 30, distance: 36 });
});

test('an exercise used twice compares like with like', () => {
  const history = [log({ itemId: 'i', reps: 8 }), log({ itemId: 'j', reps: 12, completedAt: 2 })];
  expect(lastSessionLogs(history, 'i').map((l) => l.reps)).toEqual([8]);
  expect(lastSessionLogs(history, 'other')).toHaveLength(2);
  expect(lastSessionLogs([])).toEqual([]);
});

test('formats sets', () => {
  expect(formatSet({ weight: 185, weightUnit: 'lb', reps: 8 })).toBe('185 lb × 8');
  expect(formatSet({ reps: 8 })).toBe('8 reps');
  expect(formatSet({ durationSec: 20 })).toBe('20 s');
  expect(formatSet({ distance: 36.576, weight: 50, weightUnit: 'lb' })).toBe('40 yd · 50 lb');
  expect(formatSet({})).toBe('Done');
});

test('finds the latest reminder', () => {
  expect(lastReminder([log({ nextTime: 'up' }), log({ setIndex: 1, nextTime: 'down' })])).toBe('down');
  expect(lastReminder([log({})])).toBeUndefined();
});
