import { duplicateMessage, findByName } from '../core/exercise';
import { withoutTemplate } from '../core/split';
import { duplicateTemplate, type TemplateFields } from '../core/template';
import type { Exercise, Settings, Split, Template } from '../core/types';
import { db } from './db';
import { getSettings } from './settings';

export interface Plan {
  exercises: Exercise[];
  templates: Template[];
  splits: Split[];
  settings: Settings;
}

/** Everything the planning screens need. Small enough to load whole. */
export async function loadPlan(): Promise<Plan> {
  const [exercises, templates, splits, settings] = await Promise.all([
    db.exercises.toArray(),
    db.templates.toArray(),
    db.splits.toArray(),
    getSettings(),
  ]);
  return { exercises, templates, splits, settings };
}

/** Creates (no id) or updates a template. Rejects duplicate names at the moment of saving. */
export function saveTemplate(fields: TemplateFields, id?: string): Promise<string> {
  return db.transaction('rw', db.templates, async () => {
    const all = await db.templates.toArray();
    const duplicate = findByName(all, fields.name, id);
    if (duplicate) throw new Error(duplicateMessage(duplicate));
    const current = id === undefined ? undefined : all.find((template) => template.id === id);
    if (id !== undefined && !current) throw new Error('This workout no longer exists.');
    const saved: Template = { ...fields, id: id ?? crypto.randomUUID(), archived: current?.archived ?? false };
    await db.templates.put(saved);
    return saved.id;
  });
}

export function copyTemplate(id: string): Promise<string> {
  return db.transaction('rw', db.templates, async () => {
    const all = await db.templates.toArray();
    const source = all.find((template) => template.id === id);
    if (!source) throw new Error('This workout no longer exists.');
    const copy = duplicateTemplate(source, all, () => crypto.randomUUID());
    await db.templates.add(copy);
    return copy.id;
  });
}

export async function setTemplateArchived(id: string, archived: boolean): Promise<void> {
  await db.templates.update(id, { archived });
}

/** Gone for good, and out of every split. Past sessions keep their own copy of what was planned. */
export function deleteTemplate(id: string): Promise<void> {
  return db.transaction('rw', db.templates, db.splits, async () => {
    const splits = await db.splits.toArray();
    await db.splits.bulkPut(
      splits.filter((split) => split.templateIds.includes(id)).map((split) => withoutTemplate(split, id)),
    );
    await db.templates.delete(id);
  });
}
