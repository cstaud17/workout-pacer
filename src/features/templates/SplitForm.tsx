import { useState } from 'react';
import { leaveForm, navigate, useUnsavedGuard } from '../../components/navigation';
import {
  ErrorNote, Field, inputClass, OrderButtons, primaryButton, Screen, secondaryButton,
} from '../../components/ui';
import type { Route } from '../../core/route';
import { addSlot, removeSlot, toSplitDraft, validateSplit, type SplitDraft, type SplitErrors } from '../../core/split';
import { move } from '../../core/template';
import type { Split } from '../../core/types';
import { saveSplit } from '../../db/splits';
import { loadPlan, type Plan } from '../../db/templates';
import { useLiveQuery } from '../../db/useLiveQuery';

export function SplitForm({ id }: { id?: string }) {
  const { data, error } = useLiveQuery(loadPlan);
  const split = data?.splits.find((candidate) => candidate.id === id);
  if (!data || (id !== undefined && !split)) {
    return (
      <Screen title={data ? 'Split not found' : 'Split'} back={{ route: { name: 'workouts' }, label: 'Workouts' }}>
        {error && <ErrorNote>Could not load splits: {error}</ErrorNote>}
      </Screen>
    );
  }
  return <LoadedForm split={split} plan={data} />;
}

function LoadedForm({ split, plan }: { split?: Split; plan: Plan }) {
  const [initial] = useState<SplitDraft>(() => (split ? toSplitDraft(split) : { name: '', slots: [] }));
  const [draft, setDraftState] = useState(initial);
  const [errors, setErrors] = useState<SplitErrors>({});
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  useUnsavedGuard(JSON.stringify(draft) !== JSON.stringify(initial));

  const setDraft = (value: SplitDraft) => {
    setDraftState(value);
    // Old messages would be wrong once something changes.
    setErrors({});
    setSaveError('');
  };

  const parent: Route = split ? { name: 'split', id: split.id } : { name: 'workouts' };
  const templates = new Map(plan.templates.map((template) => [template.id, template]));
  const available = plan.templates
    .filter((template) => !template.archived)
    .sort((a, b) => a.name.localeCompare(b.name));

  const save = async () => {
    const result = validateSplit(draft, plan.splits, split?.id);
    setErrors(result.ok ? {} : result.errors);
    setSaveError(result.ok ? '' : Object.values(result.errors).join(' '));
    if (!result.ok) return;
    setSaving(true);
    try {
      const id = await saveSplit(result.fields, split?.id);
      leaveForm({ name: 'split', id });
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : String(error));
      setSaving(false);
    }
  };

  return (
    <Screen
      title={split ? 'Edit split' : 'Add split'}
      back={{ route: parent, label: split?.name ?? 'Workouts' }}
      actions={
        <>
          {saveError && <ErrorNote>{saveError}</ErrorNote>}
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className={secondaryButton} onClick={() => navigate(parent)} disabled={saving}>
              Cancel
            </button>
            <button type="button" className={primaryButton} onClick={() => void save()} disabled={saving}>
              Save
            </button>
          </div>
        </>
      }
    >
      <Field label="Name" error={errors.name}>
        <input
          className={inputClass}
          placeholder="My split"
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
      </Field>
      <section className="space-y-2">
        <h2 className="font-semibold text-slate-300">Order</h2>
        {draft.slots.length === 0 && <p className="text-slate-400">Tap workouts below to add them.</p>}
        <ol className="space-y-2">
          {draft.slots.map((slot, i) => {
            const template = templates.get(slot.templateId);
            const name = template?.name ?? 'Missing workout';
            return (
              <li key={slot.key} className="space-y-2 rounded-2xl bg-slate-900 p-4">
                <label className="flex min-h-12 items-center gap-3">
                  <input
                    type="radio"
                    name="next"
                    className="size-6 shrink-0 accent-emerald-500"
                    checked={draft.nextKey === slot.key}
                    onChange={() => setDraft({ ...draft, nextKey: slot.key })}
                  />
                  <span className="min-w-0 break-words font-semibold">
                    {i + 1}. {name}
                    {template?.archived && <span className="text-sm text-amber-300"> Archived</span>}
                    {draft.nextKey === slot.key && <span className="ml-2 text-sm text-emerald-400">Next</span>}
                  </span>
                </label>
                <OrderButtons
                  name={name}
                  first={i === 0}
                  last={i === draft.slots.length - 1}
                  onMove={(by) => setDraft({ ...draft, slots: move(draft.slots, i, by) })}
                  onRemove={() => setDraft(removeSlot(draft, slot.key))}
                />
              </li>
            );
          })}
        </ol>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold text-slate-300">Add workouts</h2>
        {available.length === 0 && <p className="text-slate-400">Create a workout first.</p>}
        {available.map((template) => (
          <button
            key={template.id}
            type="button"
            className={secondaryButton}
            onClick={() => setDraft(addSlot(draft, { key: crypto.randomUUID(), templateId: template.id }))}
          >
            + {template.name}
          </button>
        ))}
      </section>
    </Screen>
  );
}
