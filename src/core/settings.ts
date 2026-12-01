import { DEFAULT_REST_SEC, DEFAULT_WORK_SEC } from './exercise';
import type { Settings, Units } from './types';

export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  units: 'lb',
  weightStep: 5,
  timersEnabled: true,
  sound: true,
  soundMode: 'mix',
  vibrate: true,
  defaultRestSec: DEFAULT_REST_SEC,
  defaultWorkSec: DEFAULT_WORK_SEC,
};

/** Fills in anything the saved row lacks, so older rows keep working. */
export function withDefaults(saved: Settings | undefined): Settings {
  return { ...DEFAULT_SETTINGS, ...saved };
}

/** A step that suits the plates of the new unit; logged weights are not changed. */
export function changeUnits(units: Units): Pick<Settings, 'units' | 'weightStep'> {
  return { units, weightStep: units === 'lb' ? 5 : 2.5 };
}

/** A positive step up to 100, with at most two decimals, or undefined. */
export function parseWeightStep(text: string): number | undefined {
  if (!/^\d{0,3}(\.\d{1,2})?$/.test(text.trim())) return undefined;
  const value = Number(text);
  return value > 0 && value <= 100 ? value : undefined;
}

export function formatLastBackup(lastBackupAt: number | undefined, now: number): string {
  if (lastBackupAt === undefined) return 'No backup yet';
  const days = Math.floor((now - lastBackupAt) / 86_400_000);
  if (days < 1) return 'Last backup: within the last day';
  return `Last backup: ${days} ${days === 1 ? 'day' : 'days'} ago`;
}
