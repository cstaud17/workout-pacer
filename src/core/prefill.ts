import { toYards, convertWeight } from './units';
import type { LogValues, NextTime, SetLog, TemplateItem, TrackingType, Units } from './types';

/** The most recent session's logs, in set order. Pass only logs from completed sessions. */
export function lastSessionLogs(history: SetLog[], itemId?: string): SetLog[] {
  const latest = history.reduce<SetLog | undefined>((a, b) => (a && a.completedAt >= b.completedAt ? a : b), undefined);
  if (!latest) return [];
  const logs = history.filter((log) => log.sessionId === latest.sessionId);
  // If the exercise is in the workout twice, compare like with like.
  const same = logs.filter((log) => log.itemId === itemId);
  return (same.length > 0 ? same : logs).sort((a, b) => a.setIndex - b.setIndex || a.completedAt - b.completedAt);
}

interface PrefillInput {
  /** Earlier completed sessions, this exercise only. */
  history: SetLog[];
  /** This session, any exercise. */
  today: SetLog[];
  item: TemplateItem;
  setIndex: number;
  tracking: TrackingType;
  units: Units;
  weightStep: number;
}

/** Last session's numbers for this set, else the previous set today, else the target. */
export function prefill({ history, today, item, setIndex, tracking, units, weightStep }: PrefillInput): LogValues {
  const last = lastSessionLogs(history, item.id).find((log) => log.setIndex === setIndex);
  const previous = today
    .filter((log) => log.itemId === item.id && log.setIndex < setIndex)
    .sort((a, b) => b.setIndex - a.setIndex)[0];
  const source = last ?? previous;

  const values: LogValues = {};
  if (tracking !== 'reps' && source?.weight !== undefined) {
    values.weight = convertWeight(source.weight, source.weightUnit ?? units, units, weightStep);
  }
  if (tracking === 'weight_reps' || tracking === 'reps') {
    const reps = source?.reps ?? item.repMin;
    if (reps !== undefined) values.reps = reps;
  } else {
    const durationSec = source?.durationSec ?? (tracking === 'time' ? item.workSec : undefined);
    if (durationSec !== undefined) values.durationSec = durationSec;
  }
  if (tracking === 'distance_time') {
    const distance = source?.distance ?? item.distance;
    if (distance !== undefined) values.distance = distance;
  }
  return values;
}

export const NEXT_TIME_LABELS = { up: 'go heavier', same: 'stay the same', down: 'go lighter' } as const;

/** The reminder left last time, if any. */
export function lastReminder(logs: SetLog[]): NextTime | undefined {
  return [...logs].reverse().find((log) => log.nextTime)?.nextTime;
}

/** e.g. "185 lb × 8", "20 s", "40 yd · 50 lb" */
export function formatSet(log: LogValues & { weightUnit?: Units }): string {
  const weight = log.weight === undefined ? '' : `${log.weight} ${log.weightUnit ?? ''}`.trim();
  if (log.reps !== undefined) return weight ? `${weight} × ${log.reps}` : `${log.reps} reps`;
  const parts = [
    log.distance !== undefined && `${toYards(log.distance)} yd`,
    log.durationSec !== undefined && `${log.durationSec} s`,
    weight,
  ].filter(Boolean);
  return parts.join(' · ') || 'Done';
}
