import { cleanName, duplicateMessage, findByName, type ExerciseFields } from '../core/exercise';
import { changeExerciseItems, type ItemChange } from '../core/defaults';
import { planImport, type ImportItem } from '../core/importGuide';
import type { Exercise } from '../core/types';
import { db } from './db';

export interface ImportResult {
  added: number;
  replaced: number;
  skipped: number;
}

export function listExercises(): Promise<Exercise[]> {
  return db.exercises.toArray();
}

/**
 * Creates (no id) or updates an exercise. Rejects duplicate names at the moment of saving.
 * `inWorkouts` also changes the workouts that use it.
 */
export function saveExercise(fields: ExerciseFields, id?: string, inWorkouts?: ItemChange): Promise<string> {
  return db.transaction('rw', db.exercises, db.templates, async () => {
    const all = await db.exercises.toArray();
    const duplicate = findByName(all, fields.name, id);
    if (duplicate) throw new Error(duplicateMessage(duplicate));
    const current = id === undefined ? undefined : all.find((exercise) => exercise.id === id);
    if (id !== undefined && !current) throw new Error('This exercise no longer exists.');
    const saved: Exercise = { ...fields, id: id ?? crypto.randomUUID(), archived: current?.archived ?? false };
    await db.exercises.put(saved);
    if (inWorkouts) {
      await db.templates.bulkPut(changeExerciseItems(await db.templates.toArray(), saved.id, inWorkouts));
    }
    return saved.id;
  });
}

export async function setCues(id: string, cues: string): Promise<void> {
  await db.exercises.update(id, { cues: cues.trim() });
}

export async function setArchived(id: string, archived: boolean): Promise<void> {
  await db.exercises.update(id, { archived });
}

/** All or nothing, and planned again here in case the library changed after the preview. */
export function importExercises(items: ImportItem[], defaultRestSec: number): Promise<ImportResult> {
  return db.transaction('rw', db.exercises, async () => {
    const plan = planImport(items, await db.exercises.toArray());
    const result: ImportResult = { added: 0, replaced: 0, skipped: 0 };
    for (const [i, status] of plan.entries()) {
      const item = items[i]!;
      if (status.kind === 'invalid') throw new Error('Every included exercise needs a name.');
      if (status.kind === 'add') {
        const equipment = item.equipment.trim();
        await db.exercises.add({
          id: crypto.randomUUID(),
          name: cleanName(item.name),
          muscleGroups: item.muscleGroups,
          ...(equipment && { equipment }),
          trackingType: item.trackingType,
          cues: item.cues,
          alternativeIds: [],
          defaultRestSec,
          archived: false,
        });
        result.added++;
      } else if (status.kind === 'exists' && status.replace) {
        await db.exercises.update(status.exercise.id, { cues: item.cues });
        result.replaced++;
      } else {
        result.skipped++;
      }
    }
    return result;
  });
}
