// Rest and set-timer defaults. Workouts hold their own copies, so changing a
// default only reaches them when asked to.
import { parseSuggestion } from './suggestion';
import type { Exercise, Template, TemplateItem } from './types';

/** Seconds for one set; 0 means no timer. */
export function effectiveWorkSec(exercise: Exercise, defaultWorkSec: number): number {
  return exercise.defaultWorkSec ?? parseSuggestion(exercise.cues)?.workSec ?? defaultWorkSec;
}

export interface ItemChange {
  restSec?: number;
  /** 0 removes the timer. */
  workSec?: number;
  sets?: number;
  autoStart?: boolean;
}

export function changeItem(item: TemplateItem, { restSec, workSec, sets, autoStart }: ItemChange): TemplateItem {
  const next = { ...item };
  if (sets !== undefined) next.sets = sets;
  if (autoStart !== undefined) next.autoStart = autoStart;
  if (restSec !== undefined) next.restSec = restSec;
  if (workSec !== undefined) {
    if (workSec > 0) next.workSec = workSec;
    else delete next.workSec;
  }
  return next;
}

/** Updates every use of one exercise. Returns only the templates that use it. */
export function changeExerciseItems(templates: Template[], exerciseId: string, change: ItemChange): Template[] {
  return templates
    .filter((template) => template.items.some((item) => item.exerciseId === exerciseId))
    .map((template) => ({
      ...template,
      items: template.items.map((item) => (item.exerciseId === exerciseId ? changeItem(item, change) : item)),
    }));
}

export interface Library {
  exercises: Exercise[];
  templates: Template[];
}

export function applyRest({ exercises, templates }: Library, restSec: number): Library {
  return {
    exercises: exercises.map((exercise) => ({ ...exercise, defaultRestSec: restSec })),
    templates: templates.map((template) => ({
      ...template,
      items: template.items.map((item) => changeItem(item, { restSec })),
    })),
  };
}

/** Timed exercises, such as a plank, keep their own times: the time is their target. */
export function applyWork({ exercises, templates }: Library, workSec: number): Library {
  const timed = new Set(exercises.filter((e) => e.trackingType === 'time').map((e) => e.id));
  return {
    exercises: exercises.map((exercise) =>
      timed.has(exercise.id) ? exercise : { ...exercise, defaultWorkSec: workSec },
    ),
    templates: templates.map((template) => ({
      ...template,
      items: template.items.map((item) => (timed.has(item.exerciseId) ? item : changeItem(item, { workSec }))),
    })),
  };
}
