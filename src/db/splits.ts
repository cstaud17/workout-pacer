import { duplicateMessage, findByName } from '../core/exercise';
import { activeSplit, type SplitFields } from '../core/split';
import type { Split } from '../core/types';
import { db } from './db';

/** Creates (no id) or updates a split. A new split becomes active if none is. */
export function saveSplit(fields: SplitFields, id?: string): Promise<string> {
  return db.transaction('rw', db.splits, async () => {
    const all = await db.splits.toArray();
    const duplicate = findByName(all, fields.name, id);
    if (duplicate) throw new Error(duplicateMessage(duplicate));
    const current = id === undefined ? undefined : all.find((split) => split.id === id);
    if (id !== undefined && !current) throw new Error('This split no longer exists.');
    const saved: Split = {
      ...fields,
      id: id ?? crypto.randomUUID(),
      active: current?.active ?? activeSplit(all) === undefined,
      archived: current?.archived ?? false,
    };
    await db.splits.put(saved);
    return saved.id;
  });
}

/** Makes this the only active split. */
export function activateSplit(id: string): Promise<void> {
  return db.transaction('rw', db.splits, async () => {
    const split = await db.splits.get(id);
    if (!split || split.archived) throw new Error('Restore this split before making it active.');
    await db.splits.toCollection().modify((row) => {
      row.active = row.id === id;
    });
  });
}

/** An archived split is never active; restoring it doesn't activate it. */
export async function setSplitArchived(id: string, archived: boolean): Promise<void> {
  await db.splits.update(id, { archived, active: false });
}

export async function setNextIndex(id: string, nextIndex: number): Promise<void> {
  await db.splits.update(id, { nextIndex });
}

/** Its workouts stay; only the rotation goes. */
export async function deleteSplit(id: string): Promise<void> {
  await db.splits.delete(id);
}
