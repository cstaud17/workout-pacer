// Reads the "Suggested: 3 × 8-10 per side (Session A)" line the guide import
// puts at the top of an exercise's cues.

export interface Suggestion {
  sets: number;
  repMin?: number;
  repMax?: number;
  workSec?: number;
  /** Meters. */
  distance?: number;
  perSide: boolean;
}

const LINE =
  /^Suggested:\s*(\d+)\s*[×x]\s*(\d+)(?:\s*[-–]\s*(\d+))?(?:\s*(sec(?:onds?)?|s|min(?:utes?)?|yards?|yds?|met(?:er|re)s?|m|km|mi(?:les?)?|ft|feet|reps?)\b)?(\s*(?:per|each|a|\/)\s*(?:side|leg|arm|way|direction))?/im;

function metersPer(unit: string): number | undefined {
  if (/^y/.test(unit)) return 0.9144;
  if (/^(m|met.*)$/.test(unit)) return 1;
  if (unit === 'km') return 1000;
  if (/^mi(les?)?$/.test(unit)) return 1609.344;
  if (/^f/.test(unit)) return 0.3048;
  return undefined;
}

/** For a range of seconds or distance, the lower number is the starting target. */
export function parseSuggestion(cues: string): Suggestion | undefined {
  const match = LINE.exec(cues);
  if (!match) return undefined;
  const [, sets, low, high, rawUnit = '', side] = match;
  const base = { sets: Number(sets), perSide: side !== undefined };
  const unit = rawUnit.toLowerCase();
  if (/^s/.test(unit)) return { ...base, workSec: Number(low) };
  if (/^min/.test(unit)) return { ...base, workSec: Number(low) * 60 };
  const meters = metersPer(unit);
  if (meters !== undefined) return { ...base, distance: Number(low) * meters };
  return { ...base, repMin: Number(low), repMax: Number(high ?? low) };
}
