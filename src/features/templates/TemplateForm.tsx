import { useState } from 'react';
import { leaveForm, navigate, useUnsavedGuard } from '../../components/navigation';
import {
  ErrorNote, Field, inputClass, OrderButtons, primaryButton, Screen, secondaryButton, summaryClass,
} from '../../components/ui';
import { formatEstimate } from '../../core/estimate';
import type { Route } from '../../core/route';
import {
  formatTarget, formatTiming, move, newItemDraft, parseItem, parseItems, toItemDraft, usesDistance, usesReps, validateTemplate,
  type ItemDraft, type TemplateErrors,
} from '../../core/template';
import type { Exercise, Template } from '../../core/types';
import { loadPlan, saveTemplate, type Plan } from '../../db/templates';
import { useLiveQuery } from '../../db/useLiveQuery';
import { Stepper } from '../../components/Stepper';
import { ExercisePicker } from './ExercisePicker';

const workoutsBack = { route: { name: 'workouts' }, label: 'Workouts' } as const;

export function TemplateForm({ id }: { id?: string }) {
  const { data, error } = useLiveQuery(loadPlan);
  const template = data?.templates.find((candidate) => candidate.id === id);
  if (!data || (id !== undefined && !template)) {
    return (
      <Screen title={data ? 'Workout not found' : 'Workout'} back={workoutsBack}>
        {error && <ErrorNote>Could not load workouts: {error}</ErrorNote>}
      </Screen>
    );
  }
  return <LoadedForm template={template} plan={data} />;
}

function LoadedForm({ template, plan }: { template?: Template; plan: Plan }) {
  const [initial] = useState(() => ({
    name: template?.name ?? '',
    items: template?.items.map(toItemDraft) ?? [],
  }));
  const [name, setNameState] = useState(initial.name);
  const [items, setItemsState] = useState<ItemDraft[]>(initial.items);
  const [errors, setErrors] = useState<TemplateErrors>({ byItem: {} });
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  /** Where picked exercises go, or undefined while not picking. */
  const [picking, setPicking] = useState<'start' | 'end'>();
  useUnsavedGuard(JSON.stringify({ name, items }) !== JSON.stringify(initial));

  // Old messages would be wrong once something changes.
  const clearErrors = () => {
    setErrors({ byItem: {} });
    setSaveError('');
  };
  const setName = (value: string) => {
    setNameState(value);
    clearErrors();
  };
  const setItems = (value: ItemDraft[]) => {
    setItemsState(value);
    clearErrors();
  };

  const showPicker = (open: 'start' | 'end' | undefined) => {
    setPicking(open);
    window.scrollTo(0, 0);
  };

  if (picking) {
    return (
      <ExercisePicker
        exercises={plan.exercises}
        usedIds={items.map((item) => item.exerciseId)}
        onCancel={() => showPicker(undefined)}
        onAdd={(added) => {
          const fresh = added.map((exercise) => newItemDraft(exercise, crypto.randomUUID(), plan.settings.defaultWorkSec));
          setItems(picking === 'start' ? [...fresh, ...items] : [...items, ...fresh]);
          showPicker(undefined);
        }}
      />
    );
  }

  const exercises = new Map(plan.exercises.map((exercise) => [exercise.id, exercise]));
  const parsed = parseItems(items, plan.exercises).flatMap((result) => ('item' in result ? [result.item] : []));
  const parent: Route = template ? { name: 'template', id: template.id } : { name: 'workouts' };

  const save = async () => {
    const result = validateTemplate(name, items, plan.exercises, plan.templates, template?.id);
    setErrors(result.ok ? { byItem: {} } : result.errors);
    setSaveError('');
    if (!result.ok) {
      const { name: nameError, items: itemsError, byItem } = result.errors;
      const count = Object.keys(byItem).length;
      setSaveError(
        [nameError, itemsError, count > 0 && `Fix ${count} ${count === 1 ? 'exercise' : 'exercises'} above.`]
          .filter(Boolean)
          .join(' '),
      );
      return;
    }
    setSaving(true);
    try {
      const id = await saveTemplate(result.fields, template?.id);
      leaveForm({ name: 'template', id });
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : String(error));
      setSaving(false);
    }
  };

  return (
    <Screen
      title={template ? 'Edit workout' : 'Add workout'}
      back={{ route: parent, label: template?.name ?? 'Workouts' }}
      actions={
        <>
          {saveError && <ErrorNote>{saveError}</ErrorNote>}
          {items.length > 0 && (
            <p className="text-center text-sm text-slate-300">
              {items.length} {items.length === 1 ? 'exercise' : 'exercises'} · {formatEstimate(parsed)}
            </p>
          )}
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
          placeholder="Session A"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      {items.length > 0 && (
        <button type="button" className={secondaryButton} onClick={() => showPicker('start')}>Add at start</button>
      )}
      <ol className="space-y-3">
        {items.map((item, i) => (
          <li key={item.id}>
            <ItemCard
              item={item}
              exercise={exercises.get(item.exerciseId)}
              error={errors.byItem[item.id]}
              first={i === 0}
              last={i === items.length - 1}
              onChange={(change) =>
                setItems(items.map((other) => (other.id === item.id ? { ...other, ...change } : other)))
              }
              onMove={(by) => setItems(move(items, i, by))}
              onRemove={() => setItems(items.filter((other) => other.id !== item.id))}
            />
          </li>
        ))}
      </ol>
      <button type="button" className={secondaryButton} onClick={() => showPicker('end')}>Add exercises</button>
    </Screen>
  );
}

interface ItemCardProps {
  item: ItemDraft;
  exercise?: Exercise;
  error?: string;
  first: boolean;
  last: boolean;
  onChange: (change: Partial<ItemDraft>) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}

function ItemCard({ item, exercise, error, first, last, onChange, onMove, onRemove }: ItemCardProps) {
  const type = exercise?.trackingType ?? 'weight_reps';
  const name = exercise?.name ?? 'Missing exercise';
  const result = parseItem(item, type);
  const numberField = (label: string, key: 'sets' | 'repMin' | 'repMax' | 'workSec' | 'distanceYd' | 'restSec') => (
    <Field label={label}>
      <input
        className={inputClass}
        inputMode={key === 'distanceYd' ? 'decimal' : 'numeric'}
        value={item[key]}
        onChange={(e) => onChange({ [key]: e.target.value })}
      />
    </Field>
  );

  return (
    <section className="space-y-2 rounded-2xl bg-slate-900 p-4">
      <p className="break-words font-semibold">
        {name}
        {exercise?.archived && <span className="text-sm text-amber-300"> Archived</span>}
      </p>
      <p className="text-sm text-slate-400">
        {'item' in result
          ? `${formatTarget(result.item, type)} · ${formatTiming(result.item)}${item.priority === 'optional' ? ' · optional' : ''}`
          : <span className="text-red-400">{result.error}</span>}
      </p>
      {error && !('item' in result) && <p role="alert" className="sr-only">{name}: {error}</p>}
      <Stepper
        label="Sets"
        value={/^\d+$/.test(item.sets) ? Number(item.sets) : undefined}
        step={1}
        onChange={(sets) => onChange({ sets: sets === undefined ? '' : String(Math.max(1, Math.min(20, sets))) })}
      />
      <OrderButtons name={name} first={first} last={last} onMove={onMove} onRemove={onRemove} />
      <details>
        <summary className={summaryClass}>Sets, reps, timer and rest</summary>
        <div className="space-y-4 pt-2">
          <div className="grid grid-cols-2 gap-3">
            {numberField('Rest (seconds)', 'restSec')}
            {usesReps(type) && numberField('Min reps', 'repMin')}
            {usesReps(type) && numberField('Max reps', 'repMax')}
            {usesDistance(type) && numberField('Distance (yards)', 'distanceYd')}
            {numberField('Set timer (seconds)', 'workSec')}
          </div>
          <label className="flex min-h-12 items-center gap-3">
            <input
              type="checkbox"
              className="size-6 shrink-0 accent-emerald-500"
              checked={item.perSide}
              onChange={(e) => onChange({ perSide: e.target.checked })}
            />
            Per side
          </label>
          <label className="flex min-h-12 items-center gap-3">
            <input
              type="checkbox"
              className="size-6 shrink-0 accent-emerald-500"
              checked={item.priority === 'optional'}
              onChange={(e) => onChange({ priority: e.target.checked ? 'optional' : 'core' })}
            />
            Optional (first to cut when short on time)
          </label>
        </div>
      </details>
    </section>
  );
}
