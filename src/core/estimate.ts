import type { TemplateItem } from './types';

const SEC_PER_REP = 4;
const METERS_PER_SEC = 1;
const TRANSITION_SEC = 60;
/** Used when an item has no reps, timer or distance to go by. */
const DEFAULT_SET_SEC = 40;

type Timing = Pick<TemplateItem, 'sets' | 'repMin' | 'repMax' | 'workSec' | 'distance' | 'restSec' | 'perSide'> & {
  supersetGroup?: string;
};

function setSec({ repMin, repMax, workSec, distance, perSide }: Timing): number {
  let seconds = DEFAULT_SET_SEC;
  if (workSec !== undefined) seconds = workSec;
  else if (distance !== undefined) seconds = distance / METERS_PER_SEC;
  else if (repMin !== undefined || repMax !== undefined) {
    seconds = (((repMin ?? repMax!) + (repMax ?? repMin!)) / 2) * SEC_PER_REP;
  }
  return perSide ? seconds * 2 : seconds;
}

/**
 * Work + rest between sets + moving between exercises. A superset counts as one
 * exercise that rests after each round. A rough guide, not a promise.
 */
export function estimateSec(items: Timing[]): number {
  const blocks: Timing[][] = [];
  for (const item of items) {
    const last = blocks.at(-1);
    if (item.supersetGroup && last?.[0]?.supersetGroup === item.supersetGroup) last.push(item);
    else blocks.push([item]);
  }
  const work = blocks.reduce((sum, block) => {
    const rounds = Math.max(...block.map((item) => item.sets));
    const sets = block.reduce((total, item) => total + item.sets * setSec(item), 0);
    return sum + sets + (rounds - 1) * block.at(-1)!.restSec;
  }, 0);
  return work + Math.max(0, blocks.length - 1) * TRANSITION_SEC;
}

export function formatEstimate(items: Timing[]): string {
  return `about ${Math.max(1, Math.round(estimateSec(items) / 60))} min`;
}

