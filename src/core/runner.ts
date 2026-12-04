// The workout state machine. Every function is pure: state + event + time in,
// new state out. The database layer saves the result before the screen changes.
import { changeItem } from './defaults';
import type {
  Exercise, LogValues, RunnerPhase, RunnerState, RunnerStep, Session, SetLog, TemplateItem, TrackingType, Units,
} from './types';

export type RunnerEvent =
  | { type: 'start'; key: string }
  | { type: 'side2'; key: string }
  | { type: 'done'; key: string; values: LogValues }
  /** Moves on if the rest timer has run out. */
  | { type: 'tick' }
  | { type: 'adjustRest'; bySec: number }
  | { type: 'skipRest'; key: string }
  /** Keeps unsaved numbers safe while they are edited. */
  | { type: 'draft'; key: string; values: LogValues }
  /** Saves the latest draft, so a change made just before Save is never lost. */
  | { type: 'saveLog'; key: string }
  /** The set wasn't really done, or shouldn't be logged. */
  | { type: 'dropLog'; key: string }
  | { type: 'undo'; key: string }
  | { type: 'skipItem'; itemId: string }
  | { type: 'restoreItem'; itemId: string }
  | { type: 'addSet'; itemId: string }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'timers'; on: boolean }
  /** New timing for one exercise from now on, including a timer that is running for it. 0 removes the set timer. */
  | { type: 'adjust'; itemId: string; restSec: number; workSec: number; sets?: number }
  /** Whether this exercise's set timer starts by itself when rest ends. */
  | { type: 'autoStart'; itemId: string; on: boolean }
  /** Brings an exercise (with its superset) forward to go next. */
  | { type: 'doNext'; itemId: string };

export interface RunnerResult {
  state: RunnerState;
  /** A pending set to store as a log. */
  save?: { key: string; doneAt: number; values: LogValues };
  /** The session's plan, when it changed. */
  items?: TemplateItem[];
}

export const stepKey = (itemId: string, setIndex: number) => `${itemId}:${setIndex}`;

/** Items sharing a supersetGroup alternate, resting only after each full round. */
export function buildSteps(items: TemplateItem[]): RunnerStep[] {
  const steps: RunnerStep[] = [];
  const used = new Set<string>();
  for (const item of items) {
    if (used.has(item.id)) continue;
    const group = item.supersetGroup
      ? items.filter((other) => other.supersetGroup === item.supersetGroup)
      : [item];
    group.forEach((member) => used.add(member.id));
    const rounds = Math.max(...group.map((member) => member.sets));
    for (let setIndex = 0; setIndex < rounds; setIndex++) {
      const round = group.filter((member) => member.sets > setIndex);
      round.forEach((member, i) => {
        steps.push({
          key: stepKey(member.id, setIndex),
          itemId: member.id,
          setIndex,
          restSec: i === round.length - 1 ? member.restSec : 0,
        });
      });
    }
  }
  return steps;
}

function nextKey(state: RunnerState): string | undefined {
  return state.steps.find((step) => !state.done.includes(step.key) && !state.skipped.includes(step.itemId))?.key;
}

export function findStep(state: RunnerState, key: string | undefined): RunnerStep | undefined {
  return state.steps.find((step) => step.key === key);
}

function without(state: RunnerState, key: string): RunnerState {
  return { ...state, pending: state.pending.filter((log) => log.key !== key) };
}

/** Goes to the next set, which waits for Start unless timers are off. */
function enterNext(state: RunnerState, since: number, restEndedAt?: number): RunnerState {
  const current = nextKey(state);
  if (current === undefined) return { ...state, current: undefined, phase: { kind: 'finish', since } };
  if (!state.timersEnabled) return { ...state, current, phase: { kind: 'work', since, side: 1 } };
  return { ...state, current, phase: { kind: 'ready', since, ...(restEndedAt !== undefined && { restEndedAt }) } };
}

/** Whether a set timer starts by itself when rest ends. */
export function startsAutomatically(state: RunnerState, item: TemplateItem): boolean {
  return state.timersEnabled && item.workSec !== undefined && (item.autoStart ?? state.autoStart ?? false);
}

/** After rest: the next set, already counting down if it starts by itself. */
function afterRest(state: RunnerState, items: TemplateItem[], since: number, restEndedAt?: number): RunnerState {
  const next = enterNext(state, since, restEndedAt);
  const item = items.find((candidate) => candidate.id === findStep(next, next.current)?.itemId);
  if (next.phase.kind !== 'ready' || !item || !startsAutomatically(next, item)) return next;
  return { ...next, phase: { kind: 'work', since, endsAt: since + item.workSec! * 1000, side: 1 } };
}

/** Changes how many sets an item has, never dropping one that is done or under way. */
function resize(state: RunnerState, itemId: string, sets: number, restSec: number): { state: RunnerState; sets: number } {
  const own = state.steps.filter((s) => s.itemId === itemId);
  const busy = state.phase.kind === 'work' || state.phase.kind === 'ready' ? state.current : undefined;
  const kept = own.filter((s) => state.done.includes(s.key) || s.key === busy).length;
  const target = Math.min(30, Math.max(sets, kept, 1));
  let steps = state.steps;
  if (target > own.length) {
    const at = own.length > 0 ? steps.lastIndexOf(own.at(-1)!) + 1 : steps.length;
    const first = own.length > 0 ? Math.max(...own.map((s) => s.setIndex)) + 1 : 0;
    const added = Array.from({ length: target - own.length }, (_, i) => ({
      key: stepKey(itemId, first + i), itemId, setIndex: first + i, restSec,
    }));
    steps = [...steps.slice(0, at), ...added, ...steps.slice(at)];
  } else if (target < own.length) {
    const removable = own.filter((s) => !state.done.includes(s.key) && s.key !== busy);
    const drop = new Set(removable.slice(removable.length - (own.length - target)).map((s) => s.key));
    steps = steps.filter((s) => !drop.has(s.key));
  }
  return { state: { ...state, steps }, sets: target };
}

/** After the list of remaining sets changes. */
function refresh(state: RunnerState, now: number): RunnerState {
  const { kind } = state.phase;
  if (kind === 'rest') {
    const current = nextKey(state);
    return current === undefined ? enterNext(state, now) : { ...state, current };
  }
  const step = findStep(state, state.current);
  const stillValid = step && !state.done.includes(step.key) && !state.skipped.includes(step.itemId);
  return stillValid ? state : enterNext(state, now);
}

export function startRunner(
  items: TemplateItem[], tracking: Record<string, TrackingType>, timersEnabled: boolean, now: number,
  autoStart = false,
): RunnerState {
  const state: RunnerState = {
    version: 1, timersEnabled, autoStart, tracking, steps: buildSteps(items), phase: { kind: 'finish', since: now },
    done: [], skipped: [], pending: [],
  };
  return enterNext(state, now);
}

/** The time a phase's clock shows: where it was paused, or now. */
export function pausedOr(phase: RunnerPhase, now: number): number {
  return ('pausedAt' in phase ? phase.pausedAt : undefined) ?? now;
}

/** Only when time is the target does a set have to be started. */
export function startIsOptional(state: RunnerState, item: TemplateItem): boolean {
  return item.workSec === undefined || state.tracking[item.exerciseId] !== 'time';
}

/** Only a clock that is running can be paused. */
export function canPause({ phase, timersEnabled }: RunnerState): boolean {
  return (phase.kind === 'work' && timersEnabled) || (phase.kind === 'rest' && phase.endsAt !== undefined);
}

function timedSeconds(startedAt: number, now: number, workSec: number): number {
  return Math.min(workSec, Math.max(1, Math.round((now - startedAt) / 1000)));
}

/** Returns undefined when the event no longer applies, such as a double tap. */
export function reduce(
  state: RunnerState, event: RunnerEvent, now: number, items: TemplateItem[],
): RunnerResult | undefined {
  const { phase } = state;
  const step = findStep(state, state.current);
  const item = items.find((candidate) => candidate.id === step?.itemId);
  const pending = 'key' in event ? state.pending.find((log) => log.key === event.key) : undefined;

  switch (event.type) {
    case 'start':
      if (phase.kind !== 'ready' || event.key !== state.current) return undefined;
      return {
        state: {
          ...state,
          phase: {
            kind: 'work', since: now, side: 1,
            ...(item?.workSec !== undefined && { endsAt: now + item.workSec * 1000 }),
          },
        },
      };

    case 'side2':
      if (
        phase.kind !== 'work' || phase.side !== 1 || event.key !== state.current ||
        phase.endsAt === undefined || !item?.perSide || item.workSec === undefined
      ) return undefined;
      return { state: { ...state, phase: { kind: 'work', since: now, endsAt: now + item.workSec * 1000, side: 2 } } };

    case 'done': {
      if (event.key !== state.current || !step || !item) return undefined;
      const type = state.tracking[item.exerciseId];
      if (phase.kind !== 'work' && !(phase.kind === 'ready' && startIsOptional(state, item))) return undefined;
      const measured = phase.kind === 'work' && phase.endsAt !== undefined && item.workSec !== undefined && (type === 'time' || type === 'distance_time');
      const values = measured
        ? { ...event.values, durationSec: timedSeconds(phase.since, pausedOr(phase, now), type === 'time' ? item.workSec! : Infinity) }
        : event.values;
      const next: RunnerState = {
        ...state,
        done: [...state.done, step.key],
        pending: [...state.pending, { key: step.key, doneAt: now, values }],
      };
      const upcoming = nextKey(next);
      if (upcoming === undefined || step.restSec === 0) return { state: enterNext(next, now) };
      return {
        state: {
          ...next,
          current: upcoming,
          phase: {
            kind: 'rest', since: now,
            ...(state.timersEnabled && { endsAt: now + step.restSec * 1000 }),
          },
        },
      };
    }

    case 'tick':
      if (phase.kind !== 'rest' || phase.endsAt === undefined || phase.pausedAt !== undefined || now < phase.endsAt) {
        return undefined;
      }
      return { state: afterRest(state, items, phase.endsAt, phase.endsAt) };

    case 'adjustRest':
      if (phase.kind !== 'rest' || phase.endsAt === undefined) return undefined;
      return { state: { ...state, phase: { ...phase, endsAt: Math.max(pausedOr(phase, now), phase.endsAt + event.bySec * 1000) } } };

    case 'skipRest':
      if (phase.kind !== 'rest' || event.key !== state.current) return undefined;
      return { state: afterRest(state, items, now) };

    case 'draft':
      if (!pending) return undefined;
      return {
        state: {
          ...state,
          pending: state.pending.map((log) => (log === pending ? { ...log, values: event.values } : log)),
        },
      };

    case 'saveLog':
      if (!pending) return undefined;
      return {
        state: without(state, event.key),
        save: { key: event.key, doneAt: pending.doneAt, values: pending.values },
      };

    case 'dropLog':
      return pending && { state: without(state, event.key) };

    case 'undo': {
      if (!pending || state.done.at(-1) !== event.key) return undefined;
      const back = without({ ...state, done: state.done.slice(0, -1) }, event.key);
      const undone = findStep(back, event.key)!;
      // Undoing means going back to that set, even if its exercise was skipped since.
      const visible = { ...back, skipped: back.skipped.filter((id) => id !== undone.itemId) };
      const target = enterNext({ ...visible, done: visible.steps.map((s) => s.key).filter((k) => k !== event.key) }, now);
      return { state: { ...visible, current: event.key, phase: target.phase } };
    }

    case 'skipItem': {
      if (state.skipped.includes(event.itemId) || !state.steps.some((s) => s.itemId === event.itemId)) return undefined;
      return { state: refresh({ ...state, skipped: [...state.skipped, event.itemId] }, now) };
    }

    case 'restoreItem':
      if (!state.skipped.includes(event.itemId)) return undefined;
      return {
        state: refresh({ ...state, skipped: state.skipped.filter((id) => id !== event.itemId) }, now),
      };

    case 'doNext': {
      const target = items.find((candidate) => candidate.id === event.itemId);
      if (!target) return undefined;
      const together = new Set(
        items
          .filter((candidate) => candidate.id === target.id || (target.supersetGroup && candidate.supersetGroup === target.supersetGroup))
          .map((candidate) => candidate.id),
      );
      // A set under way finishes first; otherwise the moved exercise goes now.
      const inProgress = phase.kind === 'work' ? state.current : undefined;
      const moving = state.steps.filter(
        (s) => together.has(s.itemId) && !state.done.includes(s.key) && s.key !== inProgress,
      );
      if (moving.length === 0) return undefined;
      const others = state.steps.filter((s) => !moving.includes(s));
      const anchor = inProgress ?? nextKey(state);
      let at = anchor === undefined ? others.length : others.findIndex((s) => s.key === anchor);
      if (inProgress !== undefined) at += 1;
      if (at < 0) at = others.length;
      const steps = [...others.slice(0, at), ...moving, ...others.slice(at)];
      const skipped = state.skipped.filter((id) => !together.has(id));
      const moved: RunnerState = { ...state, steps, skipped };
      if (phase.kind === 'ready') return { state: enterNext(moved, now) };
      if (phase.kind === 'rest') return { state: { ...moved, current: nextKey(moved) } };
      return { state: refresh(moved, now) };
    }

    case 'addSet': {
      const own = state.steps.filter((s) => s.itemId === event.itemId);
      const target = items.find((candidate) => candidate.id === event.itemId);
      if (own.length === 0 || !target || own.length >= 30) return undefined;
      const setIndex = Math.max(...own.map((s) => s.setIndex)) + 1;
      const at = state.steps.lastIndexOf(own.at(-1)!) + 1;
      const added: RunnerStep = {
        key: stepKey(event.itemId, setIndex), itemId: event.itemId, setIndex, restSec: target.restSec,
      };
      const steps = [...state.steps.slice(0, at), added, ...state.steps.slice(at)];
      const skipped = state.skipped.filter((id) => id !== event.itemId);
      return { state: refresh({ ...state, steps, skipped }, now) };
    }

    case 'pause':
      if (!canPause(state) || (phase.kind !== 'work' && phase.kind !== 'rest') || phase.pausedAt !== undefined) {
        return undefined;
      }
      return { state: { ...state, phase: { ...phase, pausedAt: now } } };

    case 'resume': {
      if ((phase.kind !== 'work' && phase.kind !== 'rest') || phase.pausedAt === undefined) return undefined;
      const { pausedAt, ...running } = phase;
      const shift = Math.max(0, now - pausedAt);
      return {
        state: {
          ...state,
          phase: {
            ...running,
            since: running.since + shift,
            ...(running.endsAt !== undefined && { endsAt: running.endsAt + shift }),
          },
        },
      };
    }

    case 'adjust': {
      const target = items.find((candidate) => candidate.id === event.itemId);
      if (!target) return undefined;
      let changed = changeItem(target, { restSec: event.restSec, workSec: event.workSec });
      // Inside a superset only the last of each round rests.
      const steps = state.steps.map((s) =>
        s.itemId !== target.id || state.done.includes(s.key) || (s.restSec === 0 && target.supersetGroup)
          ? s
          : { ...s, restSec: event.restSec },
      );
      let next = phase;
      if (phase.kind === 'work' && step?.itemId === target.id && phase.endsAt !== undefined) {
        const { endsAt: _, ...rest } = phase;
        next = changed.workSec === undefined ? rest : { ...rest, endsAt: phase.since + changed.workSec * 1000 };
      }
      const lastDone = findStep(state, state.done.at(-1));
      if (phase.kind === 'rest' && phase.endsAt !== undefined && lastDone?.itemId === target.id) {
        next = { ...phase, endsAt: phase.since + event.restSec * 1000 };
      }
      let adjusted: RunnerState = { ...state, steps, phase: next };
      if (event.sets !== undefined) {
        const resized = resize(adjusted, target.id, event.sets, event.restSec);
        adjusted = refresh(resized.state, now);
        changed = { ...changed, sets: resized.sets };
      }
      return {
        state: adjusted,
        items: items.map((candidate) => (candidate === target ? changed : candidate)),
      };
    }

    case 'autoStart': {
      const target = items.find((candidate) => candidate.id === event.itemId);
      if (!target) return undefined;
      return {
        state,
        items: items.map((candidate) => (candidate === target ? { ...candidate, autoStart: event.on } : candidate)),
      };
    }

    case 'timers': {
      if (state.timersEnabled === event.on) return undefined;
      const stopped = { ...phase };
      if (!event.on && 'endsAt' in stopped) delete stopped.endsAt;
      if (!event.on && 'pausedAt' in stopped) delete stopped.pausedAt;
      // A set that was waiting for Start has nothing to wait for now.
      const next = !event.on && phase.kind === 'ready' ? { kind: 'work' as const, since: now, side: 1 as const } : stopped;
      return { state: { ...state, timersEnabled: event.on, phase: next } };
    }
  }
}

/** The same id every time, so saving twice can't create two logs. */
export function makeLog(
  session: Session, save: NonNullable<RunnerResult['save']>, units: Units,
): SetLog | undefined {
  const step = session.runnerState && findStep(session.runnerState, save.key);
  const item = session.plannedItems.find((candidate) => candidate.id === step?.itemId);
  if (!step || !item) return undefined;
  return {
    id: `${session.id}:${save.key}`,
    sessionId: session.id,
    exerciseId: item.exerciseId,
    itemId: item.id,
    setIndex: step.setIndex,
    type: item.warmup ? 'warmup' : 'working',
    completedAt: save.doneAt,
    ...cleanValues(save.values, units),
  };
}

/** Drops blanks, and records the unit whenever there is a weight. */
export function cleanValues(values: LogValues, units: Units): LogValues & { weightUnit?: Units } {
  const note = values.note?.trim();
  return {
    ...(values.weight !== undefined && { weight: values.weight, weightUnit: units }),
    ...(values.reps !== undefined && { reps: values.reps }),
    ...(values.durationSec !== undefined && { durationSec: values.durationSec }),
    ...(values.distance !== undefined && { distance: values.distance }),
    ...(note && { note }),
    ...(values.nextTime && { nextTime: values.nextTime }),
  };
}

export function trackingFor(items: TemplateItem[], exercises: Exercise[]): Record<string, TrackingType> {
  const types = new Map(exercises.map((exercise) => [exercise.id, exercise.trackingType]));
  return Object.fromEntries(items.map((item) => [item.exerciseId, types.get(item.exerciseId) ?? 'weight_reps']));
}

/** A one-off workout as a template: the sets actually lined up, added ones included. */
export function itemsToSave(session: Session): TemplateItem[] {
  const steps = session.runnerState?.steps ?? [];
  return session.plannedItems.map((item) => ({
    ...item,
    sets: Math.min(20, steps.filter((step) => step.itemId === item.id).length || item.sets),
  }));
}
