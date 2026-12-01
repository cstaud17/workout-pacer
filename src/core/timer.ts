// Timers are stored as end times. These only compare times; nothing counts ticks.

/** Whole seconds left; negative once the time has passed. */
export function secondsLeft(endsAt: number, now: number): number {
  return Math.ceil((endsAt - now) / 1000);
}

/** 75 → "1:15", for zero or more seconds. */
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** Older than this, an alert is stale: the app was paused, so it stays quiet. */
const STALE_MS = 2000;

/** Which alert falls between the last look at the clock and now. */
export function dueAlert(
  startedAt: number, endsAt: number, before: number, now: number,
): 'warning' | 'end' | undefined {
  const crossed = (at: number) => before < at && now >= at && now - at < STALE_MS;
  if (crossed(endsAt)) return 'end';
  const warnAt = endsAt - 10_000;
  return warnAt > startedAt && crossed(warnAt) ? 'warning' : undefined;
}
