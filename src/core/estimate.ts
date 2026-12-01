import type { TemplateItem } from './types';

const SEC_PER_REP = 4;
const METERS_PER_SEC = 1;
const TRANSITION_SEC = 60;
/** Used when an item has no reps, timer or distance to go by. */
const DEFAULT_SET_SEC = 40;

type Timing = Pick<TemplateItem, 'sets' | 'repMin' | 'repMax' | 'workSec' | 'distance' | 'restSec' | 'perSide'>;

function setSec({ repMin, repMax, workSec, distance, perSide }: Timing): number {
  let seconds = DEFAULT_SET_SEC;
  if (workSec !== undefined) seconds = workSec;
  else if (distance !== undefined) seconds = distance / METERS_PER_SEC;
  else if (repMin !== undefined || repMax !== undefined) {
    seconds = (((repMin ?? repMax!) + (repMax ?? repMin!)) / 2) * SEC_PER_REP;
  }
  return perSide ? seconds * 2 : seconds;
}

/** Work + rest between sets + moving between exercises. A rough guide, not a promise. */
export function estimateSec(items: Timing[]): number {
  const exercises = items.reduce((sum, item) => sum + item.sets * setSec(item) + (item.sets - 1) * item.restSec, 0);
  return exercises + Math.max(0, items.length - 1) * TRANSITION_SEC;
}

export function formatEstimate(items: Timing[]): string {
  return `about ${Math.max(1, Math.round(estimateSec(items) / 60))} min`;
}
