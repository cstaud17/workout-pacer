import { expect, test } from 'vitest';
import { buildSteps, cleanValues, itemsToSave, makeLog, reduce, startRunner, type RunnerEvent } from './runner';
import type { RunnerState, Session, TemplateItem } from './types';

const item = (id: string, over: Partial<TemplateItem> = {}): TemplateItem => ({
  id, exerciseId: `ex-${id}`, sets: 2, restSec: 60, priority: 'core', ...over,
});
const A = item('a');
const B = item('b', { sets: 1 });
const PLANK = item('p', { sets: 1, workSec: 20, perSide: true });
const tracking = { 'ex-a': 'weight_reps', 'ex-b': 'reps', 'ex-p': 'time' } as const;

const start = (items: TemplateItem[], timers = true) => startRunner(items, tracking, timers, 0);
/** Applies an event that must be accepted. */
const go = (state: RunnerState, event: RunnerEvent, now: number, items: TemplateItem[]) => {
  const result = reduce(state, event, now, items);
  expect(result, JSON.stringify(event)).toBeDefined();
  return result!.state;
};
const done = (key: string): RunnerEvent => ({ type: 'done', key, values: { reps: 8 } });

test('a whole workout runs to the finish', () => {
  const items = [A, B];
  let s = start(items);
  expect(s).toMatchObject({ current: 'a:0', phase: { kind: 'ready' } });
  s = go(s, { type: 'start', key: 'a:0' }, 500, items);
  expect(s.phase).toEqual({ kind: 'work', since: 500, side: 1 });
  s = go(s, done('a:0'), 1000, items);
  expect(s).toMatchObject({ current: 'a:1', phase: { kind: 'rest', since: 1000, endsAt: 61_000 } });
  s = go(s, { type: 'tick' }, 61_000, items);
  expect(s).toMatchObject({ current: 'a:1', phase: { kind: 'ready', since: 61_000, restEndedAt: 61_000 } });
  s = go(s, done('a:1'), 90_000, items);
  s = go(s, { type: 'skipRest', key: 'b:0' }, 91_000, items);
  s = go(s, done('b:0'), 99_000, items);
  expect(s.current).toBeUndefined();
  expect(s.phase.kind).toBe('finish');
  expect(s.pending.map((p) => p.key)).toEqual(['a:0', 'a:1', 'b:0']);
});

test('double taps and stale events do nothing', () => {
  const items = [A];
  const resting = go(start(items), done('a:0'), 0, items);
  expect(reduce(resting, done('a:0'), 1, items)).toBeUndefined();
  expect(reduce(resting, done('a:1'), 1, items)).toBeUndefined();
  expect(reduce(resting, { type: 'tick' }, 59_999, items)).toBeUndefined();
  const working = go(resting, { type: 'skipRest', key: 'a:1' }, 5, items);
  expect(reduce(working, { type: 'skipRest', key: 'a:1' }, 6, items)).toBeUndefined();
  expect(reduce(working, { type: 'adjustRest', bySec: 15 }, 6, items)).toBeUndefined();
  const saved = go(working, { type: 'saveLog', key: 'a:0' }, 7, items);
  expect(reduce(saved, { type: 'saveLog', key: 'a:0' }, 8, items)).toBeUndefined();
});

test('rest that ended while the app was closed resumes from when it ended', () => {
  const items = [A];
  const resting = go(start(items), done('a:0'), 0, items);
  expect(go(resting, { type: 'tick' }, 500_000, items).phase).toMatchObject({ kind: 'ready', restEndedAt: 60_000 });
});

test('rest can be adjusted but never into the past', () => {
  const items = [A];
  let s = go(start(items), done('a:0'), 0, items);
  s = go(s, { type: 'adjustRest', bySec: 15 }, 1000, items);
  expect(s.phase).toMatchObject({ endsAt: 75_000 });
  for (let i = 0; i < 6; i++) s = go(s, { type: 'adjustRest', bySec: -15 }, 20_000, items);
  expect(s.phase).toMatchObject({ endsAt: 20_000 });
});

test('a timed set per side waits for Start and runs each side', () => {
  const items = [PLANK];
  let s = start(items);
  expect(s.phase.kind).toBe('ready');
  expect(reduce(s, done('p:0'), 0, items)).toBeUndefined();
  s = go(s, { type: 'start', key: 'p:0' }, 1000, items);
  expect(s.phase).toMatchObject({ kind: 'work', endsAt: 21_000, side: 1 });
  s = go(s, { type: 'side2', key: 'p:0' }, 30_000, items);
  expect(s.phase).toMatchObject({ endsAt: 50_000, side: 2 });
  expect(reduce(s, { type: 'side2', key: 'p:0' }, 31_000, items)).toBeUndefined();
  expect(go(s, done('p:0'), 42_000, items).pending[0]!.values.durationSec).toBe(12);
  expect(go(s, done('p:0'), 99_000, items).pending[0]!.values.durationSec).toBe(20);
});

test('without timers nothing waits or counts down', () => {
  const items = [PLANK, A];
  let s = start(items, false);
  expect(s.phase).toEqual({ kind: 'work', since: 0, side: 1 });
  s = go(s, done('p:0'), 10, items);
  expect(s.phase).toEqual({ kind: 'rest', since: 10 });
  expect(reduce(s, { type: 'tick' }, 1e9, items)).toBeUndefined();
  expect(s.pending[0]!.values).toEqual({ reps: 8 });
});

test('turning timers off mid-workout stops the one running', () => {
  const items = [A];
  const resting = go(start(items), done('a:0'), 0, items);
  expect(go(resting, { type: 'timers', on: false }, 5, items).phase).toEqual({ kind: 'rest', since: 0 });
  expect(go(start([PLANK]), { type: 'timers', on: false }, 5, [PLANK]).phase.kind).toBe('work');
});

test('drafts survive and saving hands back the log', () => {
  const items = [A];
  let s = go(start(items), done('a:0'), 10, items);
  s = go(s, { type: 'draft', key: 'a:0', values: { reps: 6 } }, 20, items);
  expect(s.pending[0]!.values).toEqual({ reps: 6 });
  const result = reduce(s, { type: 'saveLog', key: 'a:0' }, 30, items);
  expect(result).toMatchObject({ save: { key: 'a:0', doneAt: 10, values: { reps: 6 } }, state: { pending: [] } });
  expect(go(s, { type: 'dropLog', key: 'a:0' }, 30, items).pending).toEqual([]);
});

test('undo returns to the set, but only the latest unsaved one', () => {
  const items = [A, B];
  let s = go(start(items), done('a:0'), 10, items);
  const undone = go(s, { type: 'undo', key: 'a:0' }, 20, items);
  expect(undone).toMatchObject({ current: 'a:0', phase: { kind: 'ready', since: 20 }, done: [], pending: [] });
  s = go(s, { type: 'skipRest', key: 'a:1' }, 20, items);
  s = go(s, done('a:1'), 30, items);
  expect(reduce(s, { type: 'undo', key: 'a:0' }, 40, items)).toBeUndefined();
  const skipped = go(s, { type: 'skipItem', itemId: 'a' }, 40, items);
  expect(go(skipped, { type: 'undo', key: 'a:1' }, 50, items)).toMatchObject({ current: 'a:1', skipped: [] });
});

test('undo works from the finish', () => {
  const s = go(start([B]), done('b:0'), 10, [B]);
  expect(go(s, { type: 'undo', key: 'b:0' }, 20, [B])).toMatchObject({ current: 'b:0', phase: { kind: 'ready' } });
});

test('skipping moves on, and restoring brings the exercise back next', () => {
  const items = [A, B];
  let s = go(start(items), { type: 'skipItem', itemId: 'a' }, 5, items);
  expect(s).toMatchObject({ current: 'b:0', phase: { kind: 'ready' } });
  const back = go(s, { type: 'restoreItem', itemId: 'a' }, 6, items);
  expect(back.current).toBe('b:0');
  expect(go(back, done('b:0'), 7, items)).toMatchObject({ current: 'a:0', phase: { kind: 'rest' } });
  s = go(s, { type: 'skipItem', itemId: 'b' }, 8, items);
  expect(s.phase.kind).toBe('finish');
  expect(go(s, { type: 'restoreItem', itemId: 'a' }, 9, items)).toMatchObject({ current: 'a:0', phase: { kind: 'ready' } });
});

test('skipping while resting keeps the rest and changes what is next', () => {
  const items = [A, B];
  const resting = go(start(items), done('a:0'), 0, items);
  expect(go(resting, { type: 'skipItem', itemId: 'a' }, 5, items)).toMatchObject({
    current: 'b:0', phase: { kind: 'rest', endsAt: 60_000 }, pending: [{ key: 'a:0' }],
  });
});

test('a set can be added, even after the last one', () => {
  const items = [A, B];
  const s = go(start(items), { type: 'addSet', itemId: 'a' }, 1, items);
  expect(s.steps.map((x) => x.key)).toEqual(['a:0', 'a:1', 'a:2', 'b:0']);
  const finished = go(start([B]), done('b:0'), 1, [B]);
  expect(go(finished, { type: 'addSet', itemId: 'b' }, 2, [B])).toMatchObject({ current: 'b:1', phase: { kind: 'ready' } });
});

test('supersets alternate and rest after each round', () => {
  const steps = buildSteps([item('x', { supersetGroup: 'g' }), B, item('y', { supersetGroup: 'g', sets: 3, restSec: 90 })]);
  expect(steps.map((s) => [s.key, s.restSec])).toEqual([
    ['x:0', 0], ['y:0', 90], ['x:1', 0], ['y:1', 90], ['y:2', 90], ['b:0', 60],
  ]);
});

test('logs get a fixed id and a unit only with a weight', () => {
  const session: Session = {
    id: 's', startedAt: 0, plannedItems: [A], status: 'active', runnerState: start([A]),
  };
  expect(makeLog(session, { key: 'a:1', doneAt: 9, values: { weight: 0, reps: 5, note: ' hi ' } }, 'kg')).toEqual({
    id: 's:a:1', sessionId: 's', exerciseId: 'ex-a', itemId: 'a', setIndex: 1, type: 'working',
    weight: 0, weightUnit: 'kg', reps: 5, note: 'hi', completedAt: 9,
  });
  expect(makeLog(session, { key: 'zz', doneAt: 9, values: {} }, 'kg')).toBeUndefined();
  expect(cleanValues({ reps: 0, note: ' ' }, 'lb')).toEqual({ reps: 0 });
});

test('a one-off workout is saved with the sets that were added', () => {
  const runnerState = go(start([A]), { type: 'addSet', itemId: 'a' }, 1, [A]);
  const session: Session = { id: 's', startedAt: 0, plannedItems: [A], status: 'active', runnerState };
  expect(itemsToSave(session)).toMatchObject([{ id: 'a', sets: 3 }]);
});

test('Start is optional without a timer, so a set can go straight to Done', () => {
  expect(go(start([A]), done('a:0'), 5, [A]).phase.kind).toBe('rest');
  expect(reduce(start([PLANK]), done('p:0'), 5, [PLANK])).toBeUndefined();
});

test('a paused rest stands still, even while the app is closed, then continues', () => {
  const items = [A];
  let s = go(start(items), done('a:0'), 0, items);
  s = go(s, { type: 'pause' }, 20_000, items);
  expect(reduce(s, { type: 'pause' }, 21_000, items)).toBeUndefined();
  expect(reduce(s, { type: 'tick' }, 500_000, items)).toBeUndefined();
  s = go(s, { type: 'adjustRest', bySec: 15 }, 500_000, items);
  s = go(s, { type: 'resume' }, 520_000, items);
  expect(s.phase).toEqual({ kind: 'rest', since: 500_000, endsAt: 575_000 });
  expect(reduce(s, { type: 'resume' }, 520_001, items)).toBeUndefined();
});

test('a paused rest can be shortened only to where it was paused', () => {
  const items = [A];
  let s = go(start(items), done('a:0'), 0, items);
  s = go(s, { type: 'pause' }, 50_000, items);
  s = go(s, { type: 'adjustRest', bySec: -15 }, 90_000, items);
  expect(s.phase).toMatchObject({ endsAt: 50_000, pausedAt: 50_000 });
});

test('pausing a timed set leaves the pause out of its time', () => {
  const items = [PLANK];
  let s = go(start(items), { type: 'start', key: 'p:0' }, 0, items);
  s = go(s, { type: 'pause' }, 5_000, items);
  expect(go(s, done('p:0'), 60_000, items).pending[0]!.values.durationSec).toBe(5);
  s = go(s, { type: 'resume' }, 60_000, items);
  expect(s.phase).toMatchObject({ since: 55_000, endsAt: 75_000 });
  expect(go(s, done('p:0'), 62_000, items).pending[0]!.values.durationSec).toBe(7);
});

test('only a running clock can be paused', () => {
  const items = [A];
  expect(reduce(start(items), { type: 'pause' }, 1, items)).toBeUndefined();
  expect(reduce(start(items, false), { type: 'pause' }, 1, items)).toBeUndefined();
  const paused = go(go(start(items), done('a:0'), 0, items), { type: 'pause' }, 1, items);
  expect(go(paused, { type: 'timers', on: false }, 2, items).phase).toEqual({ kind: 'rest', since: 0 });
  expect(go(paused, { type: 'skipRest', key: 'a:1' }, 2, items).phase).toEqual({ kind: 'ready', since: 2 });
});

test('a countdown on a lifting set is optional and never shortens the log', () => {
  const C = item('c', { sets: 1, workSec: 45 });
  const types = { 'ex-c': 'distance_time' } as const;
  const s = startRunner([C], types, true, 0);
  expect(go(s, done('c:0'), 5, [C]).pending[0]!.values).toEqual({ reps: 8 });
  const working = go(s, { type: 'start', key: 'c:0' }, 0, [C]);
  expect(working.phase).toMatchObject({ kind: 'work', endsAt: 45_000 });
  expect(go(working, done('c:0'), 70_000, [C]).pending[0]!.values.durationSec).toBe(70);
});

test('adjusting an exercise changes its remaining sets and its running timers', () => {
  const C = item('c', { workSec: 45, restSec: 60 });
  const items = [C, B];
  let s = go(startRunner(items, tracking, true, 0), { type: 'start', key: 'c:0' }, 1000, items);
  const result = reduce(s, { type: 'adjust', itemId: 'c', restSec: 30, workSec: 60 }, 2000, items)!;
  expect(result.items).toEqual([{ ...C, restSec: 30, workSec: 60 }, B]);
  expect(result.state.phase).toMatchObject({ kind: 'work', endsAt: 61_000 });
  expect(result.state.steps.map((x) => x.restSec)).toEqual([30, 30, 60]);
  s = go(result.state, done('c:0'), 3000, result.items!);
  expect(s.phase).toMatchObject({ kind: 'rest', endsAt: 33_000 });
  const shorter = reduce(s, { type: 'adjust', itemId: 'c', restSec: 10, workSec: 0 }, 4000, result.items!)!;
  expect(shorter.state.phase).toMatchObject({ endsAt: 13_000 });
  expect(shorter.state.steps.map((x) => x.restSec)).toEqual([30, 10, 60]);
  expect(shorter.items![0]).not.toHaveProperty('workSec');
});

test('adjusting another exercise leaves the running timer alone', () => {
  const items = [A, B];
  const resting = go(start(items), done('a:0'), 0, items);
  const result = reduce(resting, { type: 'adjust', itemId: 'b', restSec: 5, workSec: 30 }, 1, items)!;
  expect(result.state.phase).toEqual(resting.phase);
  expect(reduce(resting, { type: 'adjust', itemId: 'zz', restSec: 5, workSec: 0 }, 1, items)).toBeUndefined();
});

test('the number of sets can change mid-workout without losing finished ones', () => {
  const items = [A, B];
  let s = go(start(items), done('a:0'), 0, items);
  let r = reduce(s, { type: 'adjust', itemId: 'a', restSec: 60, workSec: 0, sets: 4 }, 1, items)!;
  expect(r.state.steps.map((x) => x.key)).toEqual(['a:0', 'a:1', 'a:2', 'a:3', 'b:0']);
  expect(r.items![0]!.sets).toBe(4);
  r = reduce(s, { type: 'adjust', itemId: 'a', restSec: 60, workSec: 0, sets: 0 }, 1, items)!;
  expect(r.state.steps.map((x) => x.key)).toEqual(['a:0', 'b:0']);
  expect(r.items![0]!.sets).toBe(1);
  expect(r.state.current).toBe('b:0');
  s = go(s, { type: 'skipRest', key: 'a:1' }, 2, items);
  r = reduce(s, { type: 'adjust', itemId: 'a', restSec: 60, workSec: 0, sets: 1 }, 3, items)!;
  expect(r.state.steps.map((x) => x.key)).toEqual(['a:0', 'a:1', 'b:0']);
});

test('a set timer can start by itself when rest ends', () => {
  const C = item('c', { workSec: 45, autoStart: true });
  const D = item('d', { workSec: 45 });
  const types = { 'ex-c': 'reps', 'ex-d': 'reps' } as const;
  let s = startRunner([C, D], types, true, 0);
  s = go(s, done('c:0'), 0, [C, D]);
  expect(go(s, { type: 'tick' }, 70_000, [C, D]).phase).toEqual({ kind: 'work', since: 60_000, endsAt: 105_000, side: 1 });
  expect(go(s, { type: 'skipRest', key: 'c:1' }, 5_000, [C, D]).phase).toMatchObject({ kind: 'work', endsAt: 50_000 });
  const manual = reduce(s, { type: 'autoStart', itemId: 'c', on: false }, 1, [C, D])!;
  expect(go(manual.state, { type: 'tick' }, 70_000, manual.items!).phase.kind).toBe('ready');
  const byDefault = startRunner([D], types, true, 0, true);
  const resting = go(go(byDefault, { type: 'start', key: 'd:0' }, 0, [D]), done('d:0'), 1, [D]);
  expect(go(resting, { type: 'tick' }, 61_000, [D]).phase.kind).toBe('work');
  const noTimers = go(startRunner([C], types, false, 0), done('c:0'), 0, [C]);
  expect(go(noTimers, { type: 'skipRest', key: 'c:1' }, 1, [C]).phase.kind).toBe('work');
});

test('a reminder for next time is kept with the set', () => {
  expect(cleanValues({ reps: 5, nextTime: 'up' }, 'lb')).toEqual({ reps: 5, nextTime: 'up' });
});

test('do next brings an exercise forward without losing the set under way', () => {
  const C = item('c', { sets: 1 });
  const items = [A, B, C];
  const ready = start(items);
  expect(go(ready, { type: 'doNext', itemId: 'c' }, 1, items)).toMatchObject({ current: 'c:0', phase: { kind: 'ready' } });
  const working = go(ready, { type: 'start', key: 'a:0' }, 1, items);
  const moved = go(working, { type: 'doNext', itemId: 'c' }, 2, items);
  expect(moved.steps.map((s) => s.key)).toEqual(['a:0', 'c:0', 'a:1', 'b:0']);
  expect(moved).toMatchObject({ current: 'a:0', phase: { kind: 'work' } });
  const resting = go(working, done('a:0'), 3, items);
  expect(go(resting, { type: 'doNext', itemId: 'b' }, 4, items)).toMatchObject({ current: 'b:0', phase: { kind: 'rest' } });
  const skipped = go(ready, { type: 'skipItem', itemId: 'c' }, 1, items);
  expect(go(skipped, { type: 'doNext', itemId: 'c' }, 2, items)).toMatchObject({ current: 'c:0', skipped: [] });
  expect(reduce(go(go(ready, done('a:0'), 1, items), { type: 'skipRest', key: 'a:1' }, 2, items), { type: 'doNext', itemId: 'zz' }, 3, items)).toBeUndefined();
});

test('warm-up sets are logged as warm-ups', () => {
  const W = item('w', { warmup: true });
  const session = { id: 's', startedAt: 0, plannedItems: [W], status: 'active' as const, runnerState: start([W]) };
  expect(makeLog(session, { key: 'w:0', doneAt: 1, values: {} }, 'lb')?.type).toBe('warmup');
});
