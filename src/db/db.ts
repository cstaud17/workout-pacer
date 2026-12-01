import Dexie, { type EntityTable } from 'dexie';
import type { Exercise, Session, SetLog, Settings, Split, Template } from '../core/types';

type WorkoutPacerDB = Dexie & {
  exercises: EntityTable<Exercise, 'id'>;
  splits: EntityTable<Split, 'id'>;
  templates: EntityTable<Template, 'id'>;
  sessions: EntityTable<Session, 'id'>;
  setLogs: EntityTable<SetLog, 'id'>;
  settings: EntityTable<Settings, 'id'>;
};

export const db = new Dexie('workout-pacer') as WorkoutPacerDB;

// Only the primary key and indexes are listed; other fields need no declaration.
// Once real data exists, change indexes by adding a version(2), never by editing
// this one. Booleans can't be indexed in IndexedDB, so `archived` and `active`
// are filtered in memory.
db.version(1).stores({
  exercises: 'id, name',
  splits: 'id',
  templates: 'id',
  sessions: 'id, startedAt, status',
  setLogs: 'id, sessionId, [exerciseId+completedAt]',
  settings: 'id',
});
