import { withDefaults } from '../core/settings';
import type { Settings } from '../core/types';
import { db } from './db';

export async function getSettings(): Promise<Settings> {
  return withDefaults(await db.settings.get('settings'));
}

export function saveSettings(change: Partial<Omit<Settings, 'id'>>): Promise<void> {
  return db.transaction('rw', db.settings, async () => {
    await db.settings.put({ ...(await getSettings()), ...change });
  });
}
