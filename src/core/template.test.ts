import { expect, test } from 'vitest';
import {
  duplicateTemplate, formatTarget, formatTiming, move, newItemDraft, parseItem, toItemDraft, validateTemplate, type ItemDraft,
} from './template';
import type { Exercise, Template, TemplateItem } from './types';

const exercise = (over: Partial<Exercise> = {}): Exercise => ({
  id: 'e', name: 'Moon hop', muscleGroups: [], trackingType: 'weight_reps', cues: '',
  alternativeIds: [], defaultRestSec: 75, archived: false, ...over,
});
const draft = (over: Partial<ItemDraft> = {}): ItemDraft => ({ ...newItemDraft(exercise(), 'i', 0), ...over });

test('a new item uses the suggestion and the exercise rest', () => {
  expect(newItemDraft(exercise({ cues: 'Suggested: 4 × 40 yd' }), 'i', 45)).toMatchObject({
    sets: '4', distanceYd: '40', restSec: '75', workSec: '45', repMin: '', perSide: false, priority: 'core',
  });
  expect(newItemDraft(exercise({ cues: 'Suggested: 3 × 8-10 per side' }), 'i', 45)).toMatchObject({
    repMin: '8', repMax: '10', perSide: true,
  });
  expect(draft()).toMatchObject({ sets: '3', repMin: '', workSec: '' });
});

test('items survive editing, including yards and superset groups', () => {
  const item: TemplateItem = {
    id: 'i', exerciseId: 'e', sets: 3, distance: 36.576, perSide: true, restSec: 60,
    priority: 'optional', supersetGroup: 'g',
  };
  expect(toItemDraft(item).distanceYd).toBe('40');
  expect(parseItem(toItemDraft(item), 'distance_time')).toEqual({ item });
});

test('only targets that fit the tracking type are kept', () => {
  const all = draft({ repMin: '8', repMax: '10', workSec: '30', distanceYd: '40' });
  const keys = (type: Exercise['trackingType']) => {
    const result = parseItem(all, type);
    return 'item' in result ? ['repMin', 'workSec', 'distance'].filter((key) => key in result.item) : result.error;
  };
  expect(keys('reps')).toEqual(['repMin', 'workSec']);
  expect(keys('time')).toEqual(['workSec']);
  expect(keys('distance_time')).toEqual(['workSec', 'distance']);
});

test('one rep number fills both ends; blank is allowed', () => {
  expect(parseItem(draft({ repMax: '5' }), 'reps')).toMatchObject({ item: { repMin: 5, repMax: 5 } });
  expect(parseItem(draft(), 'reps')).not.toHaveProperty('item.repMin');
});

test('rejects bad numbers', () => {
  const bad: [Partial<ItemDraft>, Exercise['trackingType']][] = [
    [{ sets: '0' }, 'reps'], [{ sets: '21' }, 'reps'], [{ sets: '' }, 'reps'], [{ restSec: '' }, 'reps'],
    [{ restSec: '3601' }, 'reps'], [{ repMin: '10', repMax: '8' }, 'reps'], [{ repMin: '1.5' }, 'reps'],
    [{ workSec: '0' }, 'time'], [{ distanceYd: '0' }, 'distance_time'], [{ distanceYd: 'far' }, 'distance_time'],
  ];
  for (const [over, type] of bad) expect(parseItem(draft(over), type)).toHaveProperty('error');
});

test('validates name, item count and each item', () => {
  const existing: Template[] = [{ id: 't', name: 'Moon day', items: [], archived: true }];
  expect(validateTemplate('moon-day', [], [], existing)).toEqual({
    ok: false,
    errors: { name: '"Moon day" already exists (archived).', items: 'Add at least one exercise.', byItem: {} },
  });
  const result = validateTemplate('X', [draft(), draft({ id: 'j', sets: 'x' })], [exercise()], []);
  expect(!result.ok && Object.keys(result.errors.byItem)).toEqual(['j']);
  expect(validateTemplate(' Moon  day ', [draft()], [exercise()], existing, 't')).toMatchObject({
    ok: true, fields: { name: 'Moon day' },
  });
});

test('formats targets', () => {
  const base: TemplateItem = { id: 'i', exerciseId: 'e', sets: 3, restSec: 60, priority: 'core' };
  expect(formatTarget({ ...base, repMin: 8, repMax: 10, perSide: true }, 'weight_reps')).toBe('3 × 8-10 per side');
  expect(formatTarget({ ...base, repMin: 8, repMax: 8 }, 'weight_reps')).toBe('3 × 8');
  expect(formatTarget({ ...base, distance: 36.576 }, 'weight_reps')).toBe('3 × 40 yd');
  expect(formatTarget({ ...base, workSec: 20 }, 'time')).toBe('3 × 20 s');
  expect(formatTarget({ ...base, repMin: 8, repMax: 8, workSec: 45 }, 'weight_reps')).toBe('3 × 8');
  expect(formatTarget({ ...base, workSec: 45 }, 'reps')).toBe('3 sets');
  expect(formatTiming({ ...base, workSec: 45 })).toBe('45 s timer · 60 s rest');
  expect(formatTiming(base)).toBe('no timer · 60 s rest');
  expect(formatTarget(base, 'weight_reps')).toBe('3 sets');
});

test('moves within bounds', () => {
  expect(move(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
  expect(move(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  expect(move(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
});

test('a duplicate is independent and gets an unused name', () => {
  const source: Template = {
    id: 't', name: 'A', archived: true,
    items: [{ id: 'i', exerciseId: 'e', sets: 3, restSec: 60, priority: 'core' }],
  };
  let n = 0;
  const copy = duplicateTemplate(source, [source, { ...source, id: 'u', name: 'A copy' }], () => `new${n++}`);
  expect(copy).toMatchObject({ id: 'new0', name: 'A copy 2', archived: false, items: [{ id: 'new1', exerciseId: 'e' }] });
  expect(source.items[0]!.id).toBe('i');
});
