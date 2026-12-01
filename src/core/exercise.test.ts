import { expect, test } from 'vitest';
import { emptyDraft, filterExercises, findByName, parseRestSec, toDraft, validateDraft } from './exercise';
import type { Exercise } from './types';

const make = (over: Partial<Exercise>): Exercise => ({
  id: '1', name: 'Moon press', muscleGroups: ['Chest'], trackingType: 'weight_reps', cues: '',
  alternativeIds: [], defaultRestSec: 60, archived: false, ...over,
});

test('names match ignoring case, spacing and punctuation, including archived ones', () => {
  const list = [make({ archived: true })];
  expect(findByName(list, ' moon-PRESS ')?.id).toBe('1');
  expect(findByName(list, 'Moon press', '1')).toBeUndefined();
  expect(findByName(list, 'Moon row')).toBeUndefined();
  expect(findByName([make({ name: 'Жим' })], 'Тяга')).toBeUndefined();
});

test('reports every invalid field', () => {
  const result = validateDraft(
    { ...emptyDraft(), name: ' - ', referenceUrl: 'javascript:alert(1)', defaultRestSec: '1.5', defaultWorkSec: 'x' }, [],
  );
  expect(!result.ok && Object.keys(result.errors).sort()).toEqual(['defaultRestSec', 'defaultWorkSec', 'name', 'referenceUrl']);
});

test('rejects a duplicate but lets an exercise keep its own name', () => {
  const existing = [make({ archived: true })];
  const draft = { ...emptyDraft(), name: 'Moon Press' };
  expect(validateDraft(draft, existing)).toMatchObject({
    ok: false, errors: { name: '"Moon press" already exists (archived).' },
  });
  expect(validateDraft(draft, existing, '1').ok).toBe(true);
});

test('cleans fields, drops blanks and never lists itself as an alternative', () => {
  const result = validateDraft(
    { ...emptyDraft(), name: '  Star   row ', cues: ' hi\n', alternativeIds: ['1', '2'] }, [], '1',
  );
  expect(result).toEqual({
    ok: true,
    fields: {
      name: 'Star row', muscleGroups: [], trackingType: 'weight_reps', cues: 'hi',
      alternativeIds: ['2'], defaultRestSec: 30, defaultWorkSec: 45,
    },
  });
});

test('an exercise survives draft conversion', () => {
  const exercise = make({ defaultWorkSec: 0, equipment: 'Cable', referenceUrl: 'https://example.com/a' });
  const { id, archived, ...fields } = exercise;
  expect(archived).toBe(false);
  expect(validateDraft(toDraft(exercise), [exercise], id)).toEqual({ ok: true, fields });
});

test('rest accepts whole seconds from 0 to an hour', () => {
  expect(['0', '90', '3600', '3601', '-1', '', '1e2'].map(parseRestSec)).toEqual([
    0, 90, 3600, undefined, undefined, undefined, undefined,
  ]);
});

test('search matches all words across name, muscles and equipment, sorted', () => {
  const list = [
    make({ id: 'z', name: 'Zed row', equipment: 'Cable' }),
    make({ id: 'a', name: 'Alpha row', equipment: 'Cable' }),
    make({ id: 'x', name: 'Old row', archived: true }),
  ];
  expect(filterExercises(list, 'cable ROW', false).map((e) => e.id)).toEqual(['a', 'z']);
  expect(filterExercises(list, '', true).map((e) => e.id)).toEqual(['x']);
});
