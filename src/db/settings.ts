import { applyRest, applyWork } from '../core/defaults';
import { withDefaults } from '../core/settings';
import type { Settings } from '../core/types';
import { db } from './db';

export async function getSettings(): Promise<Settings> {
  return withDefaults(await db.settings.get('settings'));
}

export function saveSettings(change: Partial<Omit<Settings, 'id'>>): Promise<void> {
  return db.transaction('rw', db.settings, async () => {
    await db.settings.put({ ...(await getSettings()), ...change });
  });
}

/** Makes a default the current value of every exercise and workout. Open and past sessions are not touched. */
export function applyEverywhere(kind: 'rest' | 'work', seconds: number): Promise<void> {
  return db.transaction('rw', db.exercises, db.templates, async () => {
    const library = { exercises: await db.exercises.toArray(), templates: await db.templates.toArray() };
    const changed = kind === 'rest' ? applyRest(library, seconds) : applyWork(library, seconds);
    await db.exercises.bulkPut(changed.exercises);
    await db.templates.bulkPut(changed.templates);
  });
}
