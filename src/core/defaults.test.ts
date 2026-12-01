import { expect, test } from 'vitest';
import { applyRest, applyWork, changeExerciseItems, effectiveWorkSec } from './defaults';
import type { Exercise, Template, TemplateItem } from './types';

const exercise = (id: string, over: Partial<Exercise> = {}): Exercise => ({
  id, name: id, muscleGroups: [], trackingType: 'weight_reps', cues: '', alternativeIds: [],
  defaultRestSec: 90, archived: false, ...over,
});
const item = (exerciseId: string, over: Partial<TemplateItem> = {}): TemplateItem => ({
  id: `i-${exerciseId}`, exerciseId, sets: 3, restSec: 90, priority: 'core', ...over,
});
const template = (...items: TemplateItem[]): Template => ({ id: 't', name: 'T', items, archived: false });

test('an exercise’s own timer wins, then its suggestion, then the default', () => {
  const cues = 'Suggested: 3 × 20-30 s';
  expect(effectiveWorkSec(exercise('a', { defaultWorkSec: 60, cues }), 45)).toBe(60);
  expect(effectiveWorkSec(exercise('a', { defaultWorkSec: 0, cues }), 45)).toBe(0);
  expect(effectiveWorkSec(exercise('a', { cues }), 45)).toBe(20);
  expect(effectiveWorkSec(exercise('a'), 45)).toBe(45);
});

test('rest can be applied to every exercise and workout', () => {
  const library = { exercises: [exercise('a'), exercise('p', { archived: true })], templates: [template(item('a'))] };
  const result = applyRest(library, 30);
  expect(result.exercises.map((e) => e.defaultRestSec)).toEqual([30, 30]);
  expect(result.templates[0]!.items[0]!.restSec).toBe(30);
  expect(library.exercises[0]!.defaultRestSec).toBe(90);
});

test('the set timer is applied everywhere except to timed exercises', () => {
  const library = {
    exercises: [exercise('a'), exercise('p', { trackingType: 'time' })],
    templates: [template(item('a'), item('p', { workSec: 20 }))],
  };
  const result = applyWork(library, 45);
  expect(result.exercises.map((e) => e.defaultWorkSec)).toEqual([45, undefined]);
  expect(result.templates[0]!.items.map((i) => i.workSec)).toEqual([45, 20]);
  const none = applyWork(result, 0);
  expect(none.exercises[0]!.defaultWorkSec).toBe(0);
  expect('workSec' in none.templates[0]!.items[0]!).toBe(false);
  expect(none.templates[0]!.items[1]!.workSec).toBe(20);
});

test('one exercise’s change reaches only the workouts that use it', () => {
  const other = { ...template(item('b')), id: 'u' };
  const result = changeExerciseItems([template(item('a'), item('b')), other], 'a', { restSec: 15 });
  expect(result.map((t) => t.id)).toEqual(['t']);
  expect(result[0]!.items.map((i) => i.restSec)).toEqual([15, 90]);
});
