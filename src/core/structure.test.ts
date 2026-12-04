import { expect, test } from 'vitest';
import { linkedWithNext, linkWithNext, moveTo, setWarmup, supersetLabels, tidyGroups, warmupsFirst } from './structure';

interface Row { id: string; warmup?: boolean; supersetGroup?: string }
const r = (id: string, over: Partial<Row> = {}): Row => ({ id, ...over });
const ids = (rows: Row[]) => rows.map((x) => x.id + (x.warmup ? 'w' : '') + (x.supersetGroup ? `[${x.supersetGroup}]` : ''));
const newId = (prefix = 'n') => {
  let n = 0;
  return () => `${prefix}${n++}`;
};

test('warm-ups come first and keep their order', () => {
  expect(ids(warmupsFirst([r('a'), r('w1', { warmup: true }), r('b'), r('w2', { warmup: true })]))).toEqual([
    'a', 'b', 'w1w', 'w2w',
  ].sort((x, y) => Number(y.endsWith('w')) - Number(x.endsWith('w'))));
});

test('tidying splits broken groups and drops lone members', () => {
  const rows = [r('a', { supersetGroup: 'g' }), r('b', { supersetGroup: 'g' }), r('c'), r('d', { supersetGroup: 'g' }), r('e', { supersetGroup: 'g' }), r('f', { supersetGroup: 'h' })];
  expect(ids(tidyGroups(rows, newId()))).toEqual(['a[g]', 'b[g]', 'c', 'd[n0]', 'e[n0]', 'f']);
  const across = [r('w', { warmup: true, supersetGroup: 'g' }), r('a', { supersetGroup: 'g' })];
  expect(ids(tidyGroups(across, newId()))).toEqual(['ww', 'a']);
});

test('linking joins neighbours, and unlinking splits the group there', () => {
  const rows = [r('a'), r('b'), r('c')];
  const two = linkWithNext(rows, 0, true, newId());
  expect(ids(two)).toEqual(['a[n0]', 'b[n0]', 'c']);
  const three = linkWithNext(two, 1, true, newId());
  expect(ids(three)).toEqual(['a[n0]', 'b[n0]', 'c[n0]']);
  expect(linkedWithNext(three, 1)).toBe(true);
  expect(ids(linkWithNext(three, 0, false, newId('m')))).toEqual(['a', 'b[m0]', 'c[m0]']);
  expect(ids(linkWithNext(three, 1, false, newId('m')))).toEqual(['a[n0]', 'b[n0]', 'c']);
  expect(linkWithNext(rows, 2, true, newId())).toBe(rows);
});

test('moving to a place keeps warm-ups first and supersets whole', () => {
  const rows = [r('w', { warmup: true }), r('a'), r('b'), r('c')];
  expect(ids(moveTo(rows, 3, 1, newId()))).toEqual(['w', 'c', 'a', 'b'].map((x) => (x === 'w' ? 'ww' : x)));
  expect(ids(moveTo(rows, 1, 0, newId()))).toEqual(['ww', 'a', 'b', 'c']);
  const pair = [r('a', { supersetGroup: 'g' }), r('b', { supersetGroup: 'g' }), r('c')];
  expect(ids(moveTo(pair, 0, 2, newId()))).toEqual(['b', 'c', 'a']);
  expect(moveTo(rows, 1, 1, newId())).toBe(rows);
});

test('marking a warm-up moves it to the end of the warm-ups, and back', () => {
  const rows = [r('w', { warmup: true }), r('a'), r('b', { supersetGroup: 'g' }), r('c', { supersetGroup: 'g' })];
  expect(ids(setWarmup(rows, 2, true, newId()))).toEqual(['ww', 'bw', 'a', 'c']);
  expect(ids(setWarmup(rows, 0, false, newId()))).toEqual(['w', 'a', 'b[g]', 'c[g]']);
});

test('superset labels go A1, A2, B1 in order', () => {
  const rows = [r('a', { supersetGroup: 'x' }), r('b', { supersetGroup: 'x' }), r('c'), r('d', { supersetGroup: 'y' }), r('e', { supersetGroup: 'y' }), r('f', { supersetGroup: 'z' })];
  expect(supersetLabels(rows)).toEqual({ a: 'A1', b: 'A2', d: 'B1', e: 'B2' });
});
