import { expect, test } from 'vitest';
import { withoutTemplate, addSlot, findNext, removeSlot, toSplitDraft, validateSplit } from './split';
import { move } from './template';
import type { Split, Template } from './types';

const split = (over: Partial<Split> = {}): Split => ({
  id: 's', name: 'Moon split', templateIds: ['a', 'b', 'c'], nextIndex: 1, active: true, archived: false, ...over,
});
const templates = (...archived: string[]): Template[] =>
  ['a', 'b', 'c'].map((id) => ({ id, name: id, items: [], archived: archived.includes(id) }));
const nextId = (draft: ReturnType<typeof toSplitDraft>) => {
  const result = validateSplit(draft, []);
  return result.ok ? result.fields.templateIds[result.fields.nextIndex] : result.errors;
};

test('next skips archived workouts and wraps around', () => {
  expect(findNext([split()], templates())).toMatchObject({ index: 1, template: { id: 'b' } });
  expect(findNext([split({ nextIndex: 2 })], templates('c'))).toMatchObject({ index: 0 });
  expect(findNext([split()], templates('a', 'b', 'c'))).toBeUndefined();
  expect(findNext([split({ nextIndex: 99 })], templates())).toBeDefined();
});

test('there is no next workout without an active split', () => {
  expect(findNext([split({ active: false })], templates())).toBeUndefined();
  expect(findNext([split({ archived: true })], templates())).toBeUndefined();
  expect(findNext([split({ templateIds: [] })], templates())).toBeUndefined();
});

test('reordering keeps the same next workout', () => {
  const draft = toSplitDraft(split());
  expect(nextId({ ...draft, slots: move(draft.slots, 1, -1) })).toBe('b');
});

test('removing keeps or advances the next workout', () => {
  const draft = toSplitDraft(split());
  expect(nextId(removeSlot(draft, 'slot-0'))).toBe('b');
  expect(nextId(removeSlot(draft, 'slot-1'))).toBe('c');
  expect(nextId(removeSlot(toSplitDraft(split({ nextIndex: 2 })), 'slot-2'))).toBe('a');
});

test('the same workout can appear twice', () => {
  const draft = addSlot(toSplitDraft(split({ templateIds: ['a', 'b'], nextIndex: 0 })), { key: 'x', templateId: 'a' });
  expect(validateSplit({ ...draft, nextKey: 'x' }, [])).toMatchObject({
    ok: true, fields: { templateIds: ['a', 'b', 'a'], nextIndex: 2 },
  });
});

test('the first workout added becomes next, and emptying clears it', () => {
  const draft = addSlot({ name: 'x', slots: [] }, { key: 'k', templateId: 'a' });
  expect(draft.nextKey).toBe('k');
  expect(removeSlot(draft, 'k').nextKey).toBeUndefined();
});

test('needs a unique name and a workout', () => {
  expect(validateSplit({ name: 'moon SPLIT', slots: [] }, [split()])).toEqual({
    ok: false, errors: { name: '"Moon split" already exists.', slots: 'Add at least one workout.' },
  });
});

test('deleting a workout takes every copy of it out and keeps the next one', () => {
  const s = split({ templateIds: ['a', 'b', 'a', 'c'], nextIndex: 3 });
  expect(withoutTemplate(s, 'a')).toMatchObject({ templateIds: ['b', 'c'], nextIndex: 1 });
  expect(withoutTemplate({ ...s, nextIndex: 2 }, 'a')).toMatchObject({ templateIds: ['b', 'c'], nextIndex: 1 });
  expect(withoutTemplate({ ...s, nextIndex: 2 }, 'c')).toMatchObject({ templateIds: ['a', 'b', 'a'], nextIndex: 2 });
  expect(withoutTemplate(split({ templateIds: ['a'], nextIndex: 0 }), 'a')).toMatchObject({ templateIds: [], nextIndex: 0 });
  expect(withoutTemplate(s, 'zz')).toEqual(s);
});
