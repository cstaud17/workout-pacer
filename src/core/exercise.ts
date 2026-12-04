import { effectiveWorkSec } from './defaults';
import type { Exercise, TrackingType } from './types';
import { safeWebUrl } from './url';

export const DEFAULT_REST_SEC = 30;
export const DEFAULT_WORK_SEC = 45;
export const MAX_REST_SEC = 3600;

export const TRACKING_LABELS: Record<TrackingType, string> = {
  weight_reps: 'Weight × reps',
  reps: 'Reps only',
  time: 'Time',
  distance_time: 'Distance / time',
};

/** A fixed list, so later volume charts don't split "Quad" and "Quads". */
export const MUSCLE_GROUPS = [
  'Chest', 'Back', 'Upper back', 'Shoulders', 'Biceps', 'Triceps', 'Forearms',
  'Core', 'Glutes', 'Quads', 'Hamstrings', 'Calves', 'Cardio',
];

/** What the form holds. Text fields stay text until validated. */
export interface ExerciseDraft {
  name: string;
  muscleGroups: string[];
  equipment: string;
  trackingType: TrackingType;
  cues: string;
  referenceUrl: string;
  alternativeIds: string[];
  defaultRestSec: string;
  /** Blank means no timer. */
  defaultWorkSec: string;
  warmup: boolean;
}

export type ExerciseFields = Omit<Exercise, 'id' | 'archived'>;
export type DraftErrors = Partial<Record<'name' | 'referenceUrl' | 'defaultRestSec' | 'defaultWorkSec', string>>;
export type ValidationResult =
  | { ok: true; fields: ExerciseFields }
  | { ok: false; errors: DraftErrors };

export function emptyDraft(restSec = DEFAULT_REST_SEC, workSec = DEFAULT_WORK_SEC): ExerciseDraft {
  return {
    name: '',
    muscleGroups: [],
    equipment: '',
    trackingType: 'weight_reps',
    cues: '',
    referenceUrl: '',
    alternativeIds: [],
    warmup: false,
    defaultRestSec: String(restSec),
    defaultWorkSec: workSec > 0 ? String(workSec) : '',
  };
}

export function toDraft(exercise: Exercise, defaultWorkSec = DEFAULT_WORK_SEC): ExerciseDraft {
  const workSec = effectiveWorkSec(exercise, defaultWorkSec);
  return {
    name: exercise.name,
    muscleGroups: exercise.muscleGroups,
    equipment: exercise.equipment ?? '',
    trackingType: exercise.trackingType,
    cues: exercise.cues,
    referenceUrl: exercise.referenceUrl ?? '',
    alternativeIds: exercise.alternativeIds,
    warmup: exercise.warmup ?? false,
    defaultRestSec: String(exercise.defaultRestSec),
    defaultWorkSec: workSec > 0 ? String(workSec) : '',
  };
}

export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/** Two names are duplicates when they match ignoring case, spacing and punctuation. */
export function nameKey(name: string): string {
  return name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
}

interface Named {
  id: string;
  name: string;
  archived: boolean;
}

/** Includes archived entries, so restoring one can never create a duplicate. */
export function findByName<T extends Named>(list: T[], name: string, exceptId?: string): T | undefined {
  const key = nameKey(name);
  return list.find((entry) => entry.id !== exceptId && nameKey(entry.name) === key);
}

/** Whole seconds in range, or undefined. */
export function parseRestSec(text: string): number | undefined {
  if (!/^\d+$/.test(text.trim())) return undefined;
  const seconds = Number(text);
  return seconds <= MAX_REST_SEC ? seconds : undefined;
}

export function duplicateMessage(existing: Named): string {
  return `"${existing.name}" already exists${existing.archived ? ' (archived)' : ''}.`;
}

export function validateDraft(draft: ExerciseDraft, existing: Exercise[], id?: string): ValidationResult {
  const errors: DraftErrors = {};
  const name = cleanName(draft.name);
  const duplicate = findByName(existing, name, id);
  if (!nameKey(name)) errors.name = 'Enter a name.';
  else if (duplicate) errors.name = duplicateMessage(duplicate);

  const hasUrl = draft.referenceUrl.trim() !== '';
  const referenceUrl = hasUrl ? safeWebUrl(draft.referenceUrl) : undefined;
  if (hasUrl && !referenceUrl) errors.referenceUrl = 'Enter a full web link starting with https://';

  const defaultRestSec = parseRestSec(draft.defaultRestSec);
  if (defaultRestSec === undefined) errors.defaultRestSec = `Enter whole seconds from 0 to ${MAX_REST_SEC}.`;

  const defaultWorkSec = parseRestSec(draft.defaultWorkSec.trim() || '0');
  if (defaultWorkSec === undefined) {
    errors.defaultWorkSec = `Enter whole seconds up to ${MAX_REST_SEC}, or leave blank for no timer.`;
  }

  if (Object.keys(errors).length > 0 || defaultRestSec === undefined || defaultWorkSec === undefined) return { ok: false, errors };
  const equipment = cleanName(draft.equipment);
  return {
    ok: true,
    fields: {
      name,
      muscleGroups: draft.muscleGroups,
      ...(equipment && { equipment }),
      trackingType: draft.trackingType,
      cues: draft.cues.trim(),
      ...(referenceUrl && { referenceUrl }),
      alternativeIds: draft.alternativeIds.filter((alternativeId) => alternativeId !== id),
      ...(draft.warmup && { warmup: true }),
      defaultRestSec,
      defaultWorkSec,
    },
  };
}

/** Sorted exercises whose name, muscles or equipment contain every search word. */
export function filterExercises(exercises: Exercise[], query: string, archived: boolean): Exercise[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return exercises
    .filter((exercise) => {
      if (exercise.archived !== archived) return false;
      const text = [exercise.name, ...exercise.muscleGroups, exercise.equipment ?? ''].join(' ').toLowerCase();
      return words.every((word) => text.includes(word));
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}
