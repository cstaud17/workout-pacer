// Data types for the whole app (SPEC.md section 5, with the changes approved
// in Phase 0). Pure TypeScript: nothing in src/core may import React or Dexie.
// All timestamps are epoch milliseconds.

export type TrackingType = 'weight_reps' | 'reps' | 'time' | 'distance_time';
export type Units = 'lb' | 'kg';
export type Priority = 'core' | 'optional';
export type SetType = 'warmup' | 'working' | 'drop';
export type SessionStatus = 'active' | 'completed' | 'abandoned';

export interface Exercise {
  id: string;
  name: string;
  muscleGroups: string[];
  equipment?: string;
  trackingType: TrackingType;
  /** Markdown, permanent notes. */
  cues: string;
  referenceUrl?: string;
  alternativeIds: string[];
  defaultRestSec: number;
  archived: boolean;
}

/** Owns its templates and their order; templates don't point back. */
export interface Split {
  id: string;
  name: string;
  templateIds: string[];
  nextIndex: number;
  active: boolean;
  archived: boolean;
}

export interface TemplateItem {
  /** Identifies this slot, since an exercise can appear twice in a template. */
  id: string;
  exerciseId: string;
  sets: number;
  repMin?: number;
  repMax?: number;
  /** Optional work timer (timed sets). */
  workSec?: number;
  /** Target distance, always meters. */
  distance?: number;
  /** Targets are for each side, so a set takes twice as long. */
  perSide?: boolean;
  restSec: number;
  priority: Priority;
  /** Items sharing a group alternate. */
  supersetGroup?: string;
}

export interface Template {
  id: string;
  name: string;
  items: TemplateItem[];
  archived: boolean;
}

/** Placeholder: the state machine's fields are designed in Phase 3. */
export interface RunnerState {
  version: number;
}

export interface Session {
  id: string;
  templateId?: string;
  startedAt: number;
  endedAt?: number;
  timeBudgetMin?: number;
  /** Snapshot, so later template edits don't rewrite history. */
  plannedItems: TemplateItem[];
  status: SessionStatus;
  /** For crash-safe resume. */
  runnerState?: RunnerState;
  notes?: string;
}

export interface SetLog {
  id: string;
  sessionId: string;
  /** What was actually performed; differs from the planned item after a swap. */
  exerciseId: string;
  /** The planned TemplateItem.id this set fulfils; absent if unplanned. */
  itemId?: string;
  setIndex: number;
  type: SetType;
  weight?: number;
  /** Unit of `weight` when it was logged. Set whenever `weight` is. */
  weightUnit?: Units;
  reps?: number;
  durationSec?: number;
  /** Always meters. */
  distance?: number;
  rir?: number;
  note?: string;
  completedAt: number;
}

/** Stored as a single row. */
export interface Settings {
  id: 'settings';
  units: Units;
  weightStep: number;
  timersEnabled: boolean;
  sound: boolean;
  vibrate: boolean;
  defaultRestSec: number;
  lastBackupAt?: number;
}
