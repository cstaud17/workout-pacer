import type { BackupData } from '../core/backup';
import { db } from './db';

/** One consistent snapshot of every table. */
export function readAll(): Promise<BackupData> {
  return db.transaction('r', db.tables, async () => ({
    exercises: await db.exercises.toArray(),
    splits: await db.splits.toArray(),
    templates: await db.templates.toArray(),
    sessions: await db.sessions.toArray(),
    setLogs: await db.setLogs.toArray(),
    settings: await db.settings.toArray(),
  }));
}

/** Replaces everything or, if anything fails, nothing. */
export function replaceAll(data: BackupData): Promise<void> {
  return db.transaction('rw', db.tables, async () => {
    if ((await db.sessions.where('status').equals('active').count()) > 0) {
      throw new Error('Finish or discard your open workout first.');
    }
    await Promise.all(db.tables.map((table) => table.clear()));
    await db.exercises.bulkAdd(data.exercises);
    await db.splits.bulkAdd(data.splits);
    await db.templates.bulkAdd(data.templates);
    await db.sessions.bulkAdd(data.sessions);
    await db.setLogs.bulkAdd(data.setLogs);
    await db.settings.bulkAdd(data.settings);
  });
}
