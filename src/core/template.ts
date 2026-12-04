import { cleanName, duplicateMessage, findByName, MAX_REST_SEC, nameKey } from './exercise';
import { effectiveWorkSec } from './defaults';
import { parseSuggestion } from './suggestion';
import { fromYards, toYards as yards } from './units';
import type { Exercise, Priority, Template, TemplateItem, TrackingType } from './types';

const DEFAULT_SETS = 3;

/** An item in the editor. Numbers stay text until validated. */
export interface ItemDraft {
  id: string;
  exerciseId: string;
  sets: string;
  repMin: string;
  repMax: string;
  workSec: string;
  distanceYd: string;
  restSec: string;
  perSide: boolean;
  priority: Priority;
  supersetGroup?: string;
  warmup?: boolean;
}

export type TemplateFields = Pick<Template, 'name' | 'items'>;
export interface TemplateErrors {
  name?: string;
  items?: string;
  /** By item id. */
  byItem: Record<string, string>;
}
export type TemplateValidation =
  | { ok: true; fields: TemplateFields }
  | { ok: false; errors: TemplateErrors };

const toText = (value: number | undefined) => (value === undefined ? '' : String(value));
const toYards = (meters: number | undefined) =>
  meters === undefined ? undefined : yards(meters);

/** Prefilled from the exercise's imported suggestion, if it has one. */
export function newItemDraft(exercise: Exercise, id: string, defaultWorkSec: number): ItemDraft {
  const suggestion = parseSuggestion(exercise.cues);
  const workSec = effectiveWorkSec(exercise, defaultWorkSec);
  return {
    id,
    exerciseId: exercise.id,
    sets: String(suggestion?.sets ?? DEFAULT_SETS),
    repMin: toText(suggestion?.repMin),
    repMax: toText(suggestion?.repMax),
    workSec: workSec > 0 ? String(workSec) : '',
    distanceYd: toText(toYards(suggestion?.distance)),
    restSec: String(exercise.defaultRestSec),
    perSide: suggestion?.perSide ?? false,
    priority: 'core',
    ...(exercise.warmup && { warmup: true }),
  };
}

export function toItemDraft(item: TemplateItem): ItemDraft {
  return {
    id: item.id,
    exerciseId: item.exerciseId,
    sets: String(item.sets),
    repMin: toText(item.repMin),
    repMax: toText(item.repMax),
    workSec: toText(item.workSec),
    distanceYd: toText(toYards(item.distance)),
    restSec: String(item.restSec),
    perSide: item.perSide ?? false,
    priority: item.priority,
    ...(item.supersetGroup && { supersetGroup: item.supersetGroup }),
    ...(item.warmup && { warmup: true }),
  };
}

export const usesReps = (type: TrackingType) => type === 'weight_reps' || type === 'reps';
export const usesDistance = (type: TrackingType) => type === 'distance_time';

/** undefined for blank, NaN for anything outside the range. */
function parseNumber(text: string, min: number, max: number, decimals = false): number | undefined {
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  if (!(decimals ? /^\d*\.?\d+$/ : /^\d+$/).test(trimmed)) return NaN;
  const value = Number(trimmed);
  return value >= min && value <= max ? value : NaN;
}

/** Keeps only the targets that fit how the exercise is tracked. */
export function parseItem(draft: ItemDraft, type: TrackingType): { item: TemplateItem } | { error: string } {
  const sets = parseNumber(draft.sets, 1, 20);
  if (sets === undefined || Number.isNaN(sets)) return { error: 'Sets must be 1 to 20.' };
  const restSec = parseNumber(draft.restSec, 0, MAX_REST_SEC);
  if (restSec === undefined || Number.isNaN(restSec)) return { error: `Rest must be 0 to ${MAX_REST_SEC} seconds.` };
  const workSec = parseNumber(draft.workSec, 1, 3600);
  if (Number.isNaN(workSec)) return { error: 'Set timer must be 1 to 3600 seconds, or blank.' };

  let repMin: number | undefined;
  let repMax: number | undefined;
  let distance: number | undefined;
  if (usesReps(type)) {
    const low = parseNumber(draft.repMin, 1, 999);
    const high = parseNumber(draft.repMax, 1, 999);
    if (Number.isNaN(low) || Number.isNaN(high)) return { error: 'Reps must be 1 to 999, or blank.' };
    repMin = low ?? high;
    repMax = high ?? low;
    if (repMin !== undefined && repMax !== undefined && repMin > repMax) {
      return { error: 'Minimum reps can’t be more than the maximum.' };
    }
  }
  if (usesDistance(type)) {
    const distanceYd = parseNumber(draft.distanceYd, 0.01, 100_000, true);
    if (Number.isNaN(distanceYd)) return { error: 'Distance must be a positive number of yards, or blank.' };
    if (distanceYd !== undefined) distance = fromYards(distanceYd);
  }

  return {
    item: {
      id: draft.id,
      exerciseId: draft.exerciseId,
      sets,
      ...(repMin !== undefined && { repMin, repMax }),
      ...(workSec !== undefined && { workSec }),
      ...(distance !== undefined && { distance }),
      ...(draft.perSide && { perSide: true }),
      restSec,
      priority: draft.priority,
      ...(draft.supersetGroup && { supersetGroup: draft.supersetGroup }),
      ...(draft.warmup && { warmup: true }),
    },
  };
}

/** Parses every draft it can; used for the live estimate while editing. */
export function parseItems(drafts: ItemDraft[], exercises: Exercise[]) {
  const types = new Map(exercises.map((exercise) => [exercise.id, exercise.trackingType]));
  return drafts.map((draft) => parseItem(draft, types.get(draft.exerciseId) ?? 'weight_reps'));
}

export function validateTemplate(
  name: string, drafts: ItemDraft[], exercises: Exercise[], existing: Template[], id?: string,
): TemplateValidation {
  const errors: TemplateErrors = { byItem: {} };
  const duplicate = findByName(existing, name, id);
  if (!nameKey(name)) errors.name = 'Enter a name.';
  else if (duplicate) errors.name = duplicateMessage(duplicate);
  if (drafts.length === 0) errors.items = 'Add at least one exercise.';

  const items: TemplateItem[] = [];
  for (const [i, result] of parseItems(drafts, exercises).entries()) {
    if ('item' in result) items.push(result.item);
    else errors.byItem[drafts[i]!.id] = result.error;
  }
  if (errors.name || errors.items || items.length < drafts.length) return { ok: false, errors };
  return { ok: true, fields: { name: cleanName(name), items } };
}

/** e.g. "45 s timer · 30 s rest" */
export function formatTiming(item: TemplateItem): string {
  return `${item.workSec === undefined ? 'no timer' : `${item.workSec} s timer`} · ${item.restSec} s rest`;
}

/** e.g. "3 × 8-10 per side" */
/** Only for a timed exercise is the timer the target; otherwise it is just a countdown. */
export function formatTarget(item: TemplateItem, tracking: TrackingType): string {
  const targets: string[] = [];
  if (item.repMin !== undefined && item.repMax !== undefined) {
    targets.push(item.repMin === item.repMax ? `${item.repMin}` : `${item.repMin}-${item.repMax}`);
  }
  if (item.distance !== undefined) targets.push(`${toYards(item.distance)} yd`);
  if (item.workSec !== undefined && tracking === 'time') targets.push(`${item.workSec} s`);
  const target = targets.length > 0 ? `${item.sets} × ${targets.join(' / ')}` : `${item.sets} ${item.sets === 1 ? 'set' : 'sets'}`;
  return item.perSide ? `${target} per side` : target;
}

/** Moves an entry by one place; out-of-range moves change nothing. */
export function move<T>(list: T[], index: number, by: -1 | 1): T[] {
  const target = index + by;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return list;
  const result = [...list];
  [result[index], result[target]] = [result[target]!, result[index]!];
  return result;
}

/** An independent copy: new ids throughout and an unused name. */
export function duplicateTemplate(template: Template, existing: Template[], newId: () => string): Template {
  let name = `${template.name} copy`;
  for (let n = 2; findByName(existing, name); n++) name = `${template.name} copy ${n}`;
  return { id: newId(), name, items: template.items.map((item) => ({ ...item, id: newId() })), archived: false };
}
