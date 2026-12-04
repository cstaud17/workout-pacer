import Dexie from 'dexie';
import { changeExerciseItems, changeItem } from '../core/defaults';
import { prefill } from '../core/prefill';
import { cleanValues, findStep, makeLog, reduce, startRunner, trackingFor, type RunnerEvent } from '../core/runner';
import { newItemDraft, parseItem } from '../core/template';
import type { Exercise, LogValues, Session, SetLog, Settings, TemplateItem } from '../core/types';
import { db } from './db';
import { getSettings } from './settings';

const HISTORY_LIMIT = 60;

async function findActive(): Promise<Session | undefined> {
  return db.sessions.where('status').equals('active').first();
}

/** null (not undefined) when there is none, so it differs from still loading. */
export async function getActiveSession(): Promise<Session | null> {
  return (await findActive()) ?? null;
}

/** Recent logs of an exercise from completed sessions only. */
export const exerciseHistory = (exerciseId: string) => readHistory(exerciseId);

async function readHistory(exerciseId: string): Promise<SetLog[]> {
  const logs = await db.setLogs
    .where('[exerciseId+completedAt]')
    .between([exerciseId, Dexie.minKey], [exerciseId, Dexie.maxKey])
    .reverse()
    .limit(HISTORY_LIMIT)
    .toArray();
  const ids = [...new Set(logs.map((log) => log.sessionId))];
  const sessions = await db.sessions.bulkGet(ids);
  const completed = new Set(sessions.flatMap((session) => (session?.status === 'completed' ? [session.id] : [])));
  return logs.filter((log) => completed.has(log.sessionId));
}

export interface RunnerData {
  session: Session;
  logs: SetLog[];
  exercises: Exercise[];
  settings: Settings;
  /** By exercise id. */
  history: Record<string, SetLog[]>;
}

export async function loadRunner(): Promise<RunnerData | null> {
  const session = await findActive();
  if (!session) return null;
  const exerciseIds = [...new Set(session.plannedItems.map((item) => item.exerciseId))];
  const [logs, exercises, settings, histories] = await Promise.all([
    db.setLogs.where('sessionId').equals(session.id).toArray(),
    db.exercises.toArray(),
    getSettings(),
    Promise.all(exerciseIds.map(readHistory)),
  ]);
  return {
    session, logs, exercises, settings,
    history: Object.fromEntries(exerciseIds.map((id, i) => [id, histories[i]!])),
  };
}

export type StartRequest =
  | { kind: 'template'; templateId: string; splitId: string; slotIndex: number }
  | { kind: 'one-off'; exerciseIds: string[] };

/** Creates the session with its snapshot. Refuses if one is already open. */
export function startSession(request: StartRequest): Promise<void> {
  return db.transaction('rw', db.sessions, db.templates, db.exercises, db.settings, async () => {
    if (await findActive()) throw new Error('A workout is already open.');
    const exercises = await db.exercises.toArray();
    const settings = await getSettings();
    let title = 'One-off workout';
    let plannedItems: TemplateItem[];
    if (request.kind === 'template') {
      const template = await db.templates.get(request.templateId);
      if (!template || template.items.length === 0) throw new Error('This workout no longer exists.');
      title = template.name;
      plannedItems = template.items;
    } else {
      const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]));
      plannedItems = request.exerciseIds.flatMap((id) => {
        const exercise = byId.get(id);
        if (!exercise) return [];
        const result = parseItem(newItemDraft(exercise, crypto.randomUUID(), settings.defaultWorkSec), exercise.trackingType);
        if ('item' in result) return [result.item];
        throw new Error(`${exercise.name}: ${result.error}`);
      });
      if (plannedItems.length === 0) throw new Error('Pick at least one exercise.');
    }
    const now = Date.now();
    await db.sessions.add({
      id: crypto.randomUUID(),
      ...(request.kind === 'template' && {
        templateId: request.templateId, splitId: request.splitId, slotIndex: request.slotIndex,
      }),
      title,
      startedAt: now,
      plannedItems,
      status: 'active',
      runnerState: startRunner(
        plannedItems, trackingFor(plannedItems, exercises), settings.timersEnabled, now, settings.autoStart ?? false,
      ),
    });
  });
}

/** An event as the screen sends it; numbers for a finished set are filled in here. */
export type RunnerAction = Exclude<RunnerEvent, { type: 'done' }> | { type: 'done'; key: string };

async function prefillFor(session: Session, key: string, settings: Settings): Promise<LogValues> {
  const step = session.runnerState && findStep(session.runnerState, key);
  const item = session.plannedItems.find((candidate) => candidate.id === step?.itemId);
  if (!step || !item || !session.runnerState) return {};
  return prefill({
    history: await readHistory(item.exerciseId),
    today: await db.setLogs.where('sessionId').equals(session.id).toArray(),
    item,
    setIndex: step.setIndex,
    tracking: session.runnerState.tracking[item.exerciseId] ?? 'weight_reps',
    units: settings.units,
    weightStep: settings.weightStep,
  });
}

/** Applies one action and saves the new state, with any log, before anything is shown. */
export function act(sessionId: string, action: RunnerAction): Promise<void> {
  const now = Date.now();
  return db.transaction('rw', db.sessions, db.setLogs, db.settings, async () => {
    const session = await db.sessions.get(sessionId);
    if (!session?.runnerState || session.status !== 'active') return;
    const settings = await getSettings();
    const event: RunnerEvent =
      action.type === 'done' ? { ...action, values: await prefillFor(session, action.key, settings) } : action;
    const result = reduce(session.runnerState, event, now, session.plannedItems);
    if (!result) return;
    if (result.save) {
      const log = makeLog(session, result.save, settings.units);
      if (!log) throw new Error('This set could not be matched to the workout.');
      await db.setLogs.put(log);
    }
    await db.sessions.put({
      ...session,
      runnerState: result.state,
      ...(result.items && { plannedItems: result.items }),
    });
  });
}

/** For this workout, and for the saved workout it came from. */
export function rememberAutoStart(sessionId: string, itemId: string, on: boolean): Promise<void> {
  return db.transaction('rw', [db.sessions, db.setLogs, db.settings, db.templates], async () => {
    const session = await db.sessions.get(sessionId);
    await act(sessionId, { type: 'autoStart', itemId, on });
    const template = session?.templateId ? await db.templates.get(session.templateId) : undefined;
    if (template) {
      await db.templates.put({
        ...template,
        items: template.items.map((item) => (item.id === itemId ? { ...item, autoStart: on } : item)),
      });
    }
  });
}

export interface TimingChange {
  itemId: string;
  restSec: number;
  /** 0 for no timer. */
  workSec: number;
  sets: number;
  /** Also change the saved workout this session came from. */
  inWorkout: boolean;
  /** Also make it the exercise's own default, and use it in every workout. */
  everywhere: boolean;
}

/** Changes one exercise's timing in the open workout, and optionally beyond it. */
export function adjustTiming(sessionId: string, change: TimingChange): Promise<void> {
  const { itemId, restSec, workSec, sets } = change;
  return db.transaction('rw', [db.sessions, db.setLogs, db.settings, db.templates, db.exercises], async () => {
    const session = await db.sessions.get(sessionId);
    const item = session?.plannedItems.find((candidate) => candidate.id === itemId);
    if (!session || !item) throw new Error('This exercise is no longer in the workout.');
    await act(sessionId, { type: 'adjust', itemId, restSec, workSec, sets });
    const after = (await db.sessions.get(sessionId))?.plannedItems.find((candidate) => candidate.id === itemId);
    const timing = { restSec, workSec };
    if (change.everywhere) {
      const exercise = await db.exercises.get(item.exerciseId);
      if (exercise) await db.exercises.put({ ...exercise, defaultRestSec: restSec, defaultWorkSec: workSec });
      await db.templates.bulkPut(changeExerciseItems(await db.templates.toArray(), item.exerciseId, timing));
    }
    if ((change.inWorkout || change.everywhere) && session.templateId) {
      const template = await db.templates.get(session.templateId);
      if (template) {
        await db.templates.put({
          ...template,
          items: template.items.map((other) =>
            other.id === itemId ? changeItem(other, { ...timing, sets: after?.sets ?? sets }) : other,
          ),
        });
      }
    }
  });
}

/** Corrects a saved set of the open workout. */
export function editLog(id: string, values: LogValues): Promise<void> {
  return db.transaction('rw', db.setLogs, db.settings, async () => {
    const log = await db.setLogs.get(id);
    if (!log) throw new Error('This set no longer exists.');
    const { weight: _w, weightUnit: _u, reps: _r, durationSec: _d, distance: _m, note: _n, ...rest } = log;
    await db.setLogs.put({ ...rest, ...cleanValues(values, (await getSettings()).units) });
  });
}

export async function setSessionNotes(id: string, notes: string): Promise<void> {
  await db.sessions.update(id, { notes });
}

async function close(session: Session, status: 'completed' | 'abandoned'): Promise<void> {
  const { runnerState: _, ...rest } = session;
  await db.sessions.put({ ...rest, status, endedAt: Date.now() });
}

/** Completes the workout and moves the rotation on. */
export function finishSession(id: string): Promise<void> {
  return db.transaction('rw', db.sessions, db.setLogs, db.splits, async () => {
    const session = await db.sessions.get(id);
    if (!session || session.status !== 'active') return;
    if (session.runnerState && session.runnerState.pending.length > 0) throw new Error('Save or drop the open sets first.');
    if ((await db.setLogs.where('sessionId').equals(id).count()) === 0) {
      throw new Error('Log at least one set, or discard the workout.');
    }
    await close(session, 'completed');
    const split = session.splitId === undefined ? undefined : await db.splits.get(session.splitId);
    // Only if the rotation still has this workout in that place.
    if (split && session.slotIndex !== undefined && split.templateIds[session.slotIndex] === session.templateId) {
      await db.splits.update(split.id, { nextIndex: (session.slotIndex + 1) % split.templateIds.length });
    }
  });
}

/** Keeps the saved sets, but they don't count as history and the rotation stays put. */
export function discardSession(id: string): Promise<void> {
  return db.transaction('rw', db.sessions, async () => {
    const session = await db.sessions.get(id);
    if (session?.status === 'active') await close(session, 'abandoned');
  });
}
