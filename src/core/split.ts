import { cleanName, duplicateMessage, findByName, nameKey } from './exercise';
import type { Split, Template } from './types';

/** One place in the rotation. The key tells repeats of a template apart. */
export interface SplitSlot {
  key: string;
  templateId: string;
}

export interface SplitDraft {
  name: string;
  slots: SplitSlot[];
  /** Tracked by key, so reordering keeps pointing at the same workout. */
  nextKey?: string;
}

export type SplitFields = Pick<Split, 'name' | 'templateIds' | 'nextIndex'>;
export interface SplitErrors {
  name?: string;
  slots?: string;
}
export type SplitValidation = { ok: true; fields: SplitFields } | { ok: false; errors: SplitErrors };

export function toSplitDraft(split: Split): SplitDraft {
  const slots = split.templateIds.map((templateId, i) => ({ key: `slot-${i}`, templateId }));
  return { name: split.name, slots, nextKey: slots[split.nextIndex]?.key ?? slots[0]?.key };
}

export function addSlot(draft: SplitDraft, slot: SplitSlot): SplitDraft {
  return { ...draft, slots: [...draft.slots, slot], nextKey: draft.nextKey ?? slot.key };
}

/** Removing the next workout makes the one after it next. */
export function removeSlot(draft: SplitDraft, key: string): SplitDraft {
  const index = draft.slots.findIndex((slot) => slot.key === key);
  const slots = draft.slots.filter((slot) => slot.key !== key);
  const nextKey = draft.nextKey === key ? (slots[index] ?? slots[0])?.key : draft.nextKey;
  return { ...draft, slots, nextKey };
}

export function validateSplit(draft: SplitDraft, existing: Split[], id?: string): SplitValidation {
  const errors: SplitErrors = {};
  const duplicate = findByName(existing, draft.name, id);
  if (!nameKey(draft.name)) errors.name = 'Enter a name.';
  else if (duplicate) errors.name = duplicateMessage(duplicate);
  if (draft.slots.length === 0) errors.slots = 'Add at least one workout.';
  if (errors.name || errors.slots) return { ok: false, errors };
  return {
    ok: true,
    fields: {
      name: cleanName(draft.name),
      templateIds: draft.slots.map((slot) => slot.templateId),
      nextIndex: Math.max(0, draft.slots.findIndex((slot) => slot.key === draft.nextKey)),
    },
  };
}

export interface NextWorkout {
  split: Split;
  template: Template;
  index: number;
}

export function activeSplit(splits: Split[]): Split | undefined {
  return splits.find((split) => split.active && !split.archived);
}

/** The next workout in the active split, skipping archived ones and wrapping around. */
export function findNext(splits: Split[], templates: Template[]): NextWorkout | undefined {
  const split = activeSplit(splits);
  if (!split) return undefined;
  const usable = new Map(templates.filter((template) => !template.archived).map((t) => [t.id, t]));
  const count = split.templateIds.length;
  for (let step = 0; step < count; step++) {
    const index = (split.nextIndex + step) % count;
    const template = usable.get(split.templateIds[index]!);
    if (template) return { split, template, index };
  }
  return undefined;
}

/** Takes a deleted workout out of a split, keeping the same next workout where it can. */
export function withoutTemplate(split: Split, templateId: string): Split {
  let draft = toSplitDraft(split);
  for (const slot of draft.slots.filter((s) => s.templateId === templateId)) draft = removeSlot(draft, slot.key);
  const templateIds = draft.slots.map((slot) => slot.templateId);
  const nextIndex = Math.max(0, draft.slots.findIndex((slot) => slot.key === draft.nextKey));
  return { ...split, templateIds, nextIndex };
}
