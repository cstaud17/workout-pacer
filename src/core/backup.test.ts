import { expect, test } from 'vitest';
import { backupFileName, describeData, makeBackup, parseBackup, type BackupData } from './backup';
import { startRunner } from './runner';
import { DEFAULT_SETTINGS } from './settings';
import type { Session, TemplateItem } from './types';

const item: TemplateItem = {
  id: 'i', exerciseId: 'e', sets: 3, distance: 36.576, perSide: true, restSec: 60, priority: 'core',
};
const session: Session = {
  id: 's', templateId: 't', startedAt: 1, plannedItems: [item], status: 'active', title: 'T',
  runnerState: startRunner([item], { e: 'distance_time' }, true, 1),
};
const data = (): BackupData => ({
  exercises: [{
    id: 'e', name: 'Moon hop', muscleGroups: ['Core'], trackingType: 'reps', cues: '- “hi” 🌙',
    alternativeIds: [], defaultRestSec: 60, archived: false,
  }],
  splits: [{ id: 'p', name: 'Split', templateIds: ['t', 't'], nextIndex: 1, active: true, archived: false }],
  templates: [{ id: 't', name: 'T', items: [item], archived: false }],
  sessions: [session],
  setLogs: [{
    id: 'l', sessionId: 's', exerciseId: 'e', setIndex: 0, type: 'working', weight: 12.5, weightUnit: 'lb',
    completedAt: 2,
  }],
  settings: [{ ...DEFAULT_SETTINGS, lastBackupAt: 5 }],
});
const parse = (value: unknown) => parseBackup(JSON.stringify(value));

test('a backup comes back exactly the same, including unknown fields', () => {
  const backup = makeBackup(data(), 99);
  Object.assign(backup.data.sessions[0]!, { future: { deep: [1] } });
  expect(parse(backup)).toEqual({ ok: true, backup });
});

test('an empty database is a valid backup', () => {
  const empty = { exercises: [], splits: [], templates: [], sessions: [], setLogs: [], settings: [] };
  expect(parse(makeBackup(empty, 0)).ok).toBe(true);
});

test('rejects files that are not complete backups', () => {
  const good = makeBackup(data(), 99);
  const { setLogs: _, ...missing } = good.data;
  for (const bad of [null, [], {}, { ...good, app: 'x' }, { ...good, format: 2 }, { ...good, data: missing }]) {
    expect(parse(bad).ok).toBe(false);
  }
  expect(parseBackup('not json').ok).toBe(false);
  expect(parseBackup('﻿' + JSON.stringify(good)).ok).toBe(true);
});

test('rejects damaged rows in every table', () => {
  const damage: ((d: BackupData) => unknown)[] = [
    (d) => Object.assign(d.exercises[0]!, { trackingType: 'magic' }),
    (d) => Object.assign(d.exercises[0]!, { muscleGroups: 'Core' }),
    (d) => Object.assign(d.splits[0]!, { nextIndex: -1 }),
    (d) => Object.assign(d.templates[0]!.items[0]!, { sets: 0 }),
    (d) => Object.assign(d.sessions[0]!, { status: 'paused' }),
    (d) => Object.assign(d.sessions[0]!.runnerState!, { steps: null }),
    (d) => Object.assign(d.setLogs[0]!, { completedAt: null }),
    (d) => Object.assign(d.settings[0]!, { id: 'other' }),
    (d) => d.exercises.push(d.exercises[0]!),
    (d) => d.sessions.push({ ...session, id: 's2' }),
  ];
  for (const apply of damage) {
    const broken = structuredClone(data());
    apply(broken);
    expect(parse(makeBackup(broken, 1)).ok).toBe(false);
  }
});

test('names the file by local date and counts rows', () => {
  expect(backupFileName(new Date(2026, 0, 5, 12).getTime())).toBe('workout-pacer-2026-01-05.json');
  expect(describeData(data())).toBe('1 exercise · 1 workout · 1 split · 1 session · 1 set');
});
