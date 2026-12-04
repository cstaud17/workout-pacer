import { useState } from 'react';
import { leaveForm, navigate, useUnsavedGuard } from '../../components/navigation';
import {
  ErrorNote, Field, inputClass, primaryButton, Screen, secondaryButton, summaryClass,
} from '../../components/ui';
import { formatEstimate } from '../../core/estimate';
import type { Route } from '../../core/route';
import {
  formatTarget, formatTiming, newItemDraft, parseItem, parseItems, toItemDraft, usesDistance, usesReps, validateTemplate,
  type ItemDraft, type TemplateErrors,
} from '../../core/template';
import type { Exercise, Template } from '../../core/types';
import { loadPlan, saveTemplate, type Plan } from '../../db/templates';
import { useLiveQuery } from '../../db/useLiveQuery';
import { Stepper } from '../../components/Stepper';
import { linkedWithNext, linkWithNext, moveTo, setWarmup, supersetLabels, tidyGroups, warmupsFirst } from '../../core/structure';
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
          const fresh = added.map((exercise) => ({
            ...newItemDraft(exercise, crypto.randomUUID(), plan.settings.defaultWorkSec),
            ...(picking === 'start' && { warmup: true }),
          }));
          setItems(warmupsFirst([...items, ...fresh]));
          showPicker(undefined);
        }}
      />
    );
  }

  const exercises = new Map(plan.exercises.map((exercise) => [exercise.id, exercise]));
  const newId = () => crypto.randomUUID();
  const labels = supersetLabels(items);
  const hasWarmups = items.some((item) => item.warmup);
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
      <button type="button" className={secondaryButton} onClick={() => showPicker('start')}>Add warm-ups</button>
      <ol className="space-y-3">
        {items.map((item, i) => {
          const section = items.filter((other) => Boolean(other.warmup) === Boolean(item.warmup));
          const startsSection = i === 0 || Boolean(items[i - 1]!.warmup) !== Boolean(item.warmup);
          const next = items[i + 1];
          const sameSectionNext = next !== undefined && Boolean(next.warmup) === Boolean(item.warmup);
          const linked = linkedWithNext(items, i);
          return (
            <li key={item.id} className="space-y-3">
              {startsSection && hasWarmups && (
                <h2 className="pt-2 text-lg font-semibold">{item.warmup ? 'Warm-up' : 'Workout'}</h2>
              )}
              <ItemCard
                item={item}
                exercise={exercises.get(item.exerciseId)}
                error={errors.byItem[item.id]}
                label={labels[item.id]}
                position={section.indexOf(item)}
                count={section.length}
                onChange={(change) =>
                  setItems(items.map((other) => (other.id === item.id ? { ...other, ...change } : other)))
                }
                onMoveTo={(place) => setItems(moveTo(items, i, items.indexOf(section[place]!), newId))}
                onWarmup={(on) => setItems(setWarmup(items, i, on, newId))}
                onRemove={() => setItems(tidyGroups(items.filter((other) => other.id !== item.id), newId))}
              />
              {sameSectionNext && (
                <button
                  type="button"
                  aria-pressed={linked}
                  onClick={() => setItems(linkWithNext(items, i, !linked, newId))}
                  className={`flex min-h-12 w-full items-center justify-center rounded-xl border border-dashed text-sm ${
                    linked ? 'border-emerald-500 text-emerald-400' : 'border-slate-700 text-slate-400'
                  }`}
                >
                  {linked ? '⛓ Superset with the next one · tap to split' : '+ Superset with the next one'}
                </button>
              )}
            </li>
          );
        })}
      </ol>
      <button type="button" className={secondaryButton} onClick={() => showPicker('end')}>Add exercises</button>
    </Screen>
  );
}

interface ItemCardProps {
  item: ItemDraft;
  exercise?: Exercise;
  error?: string;
  /** Its place in a superset, such as "A1". */
  label?: string;
  /** Place within its part (warm-up or workout) and how many are in it. */
  position: number;
  count: number;
  onChange: (change: Partial<ItemDraft>) => void;
  onMoveTo: (place: number) => void;
  onWarmup: (on: boolean) => void;
  onRemove: () => void;
}

function ItemCard({ item, exercise, error, label, position, count, onChange, onMoveTo, onWarmup, onRemove }: ItemCardProps) {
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
        {label && <span className="mr-2 rounded-md bg-emerald-900 px-1.5 text-emerald-300">{label}</span>}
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
      <div className="grid grid-cols-[1fr_auto] gap-2">
        {count > 1 ? (
        <label className="block">
          <span className="sr-only">Move {name} to</span>
          <select className={inputClass} value={position} onChange={(e) => onMoveTo(Number(e.target.value))}>
            {Array.from({ length: count }, (_, place) => (
              <option key={place} value={place}>
                {place === position ? `Place ${place + 1} of ${count}` : `Move to ${place + 1}`}
              </option>
            ))}
          </select>
        </label>
        ) : <span />}
        <button type="button" className={`${secondaryButton} !min-h-12 !px-4 !text-base`} onClick={onRemove}>
          Remove
        </button>
      </div>
      <label className="flex min-h-12 items-center gap-3">
        <input
          type="checkbox"
          className="size-6 shrink-0 accent-emerald-500"
          checked={Boolean(item.warmup)}
          onChange={(e) => onWarmup(e.target.checked)}
        />
        Warm-up
      </label>
      {label && <p className="text-sm text-slate-400">In a superset, only the last exercise’s rest is used, after each round.</p>}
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
