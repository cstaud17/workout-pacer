import { useState } from 'react';
import { Markdown } from '../../components/Markdown';
import { leaveForm, navigate, useUnsavedGuard } from '../../components/navigation';
import { ErrorNote, Field, inputClass, primaryButton, Screen, secondaryButton, summaryClass } from '../../components/ui';
import {
  emptyDraft, filterExercises, toDraft, toggle, validateDraft, type DraftErrors, type ExerciseDraft,
} from '../../core/exercise';
import type { Route } from '../../core/route';
import type { Exercise } from '../../core/types';
import { listExercises, saveExercise } from '../../db/exercises';
import { getSettings } from '../../db/settings';
import { useLiveQuery } from '../../db/useLiveQuery';
import { MuscleChips, TrackingSelect } from './ExerciseFields';

/** Waits for the data, so the form starts from the saved values exactly once. */
export function ExerciseForm({ id }: { id?: string }) {
  const { data, error } = useLiveQuery(listExercises);
  const { data: settings, error: settingsError } = useLiveQuery(getSettings);
  const exercise = data?.find((candidate) => candidate.id === id);
  if (!data || !settings || (id !== undefined && !exercise)) {
    return (
      <Screen
        title={data && settings ? 'Exercise not found' : 'Exercise'}
        back={{ route: { name: 'exercises' }, label: 'Exercises' }}
      >
        {(error || settingsError) && <ErrorNote>Could not load: {error || settingsError}</ErrorNote>}
      </Screen>
    );
  }
  return <LoadedForm exercise={exercise} all={data} restSec={settings.defaultRestSec} />;
}

interface LoadedFormProps {
  exercise?: Exercise;
  all: Exercise[];
  restSec: number;
}

function LoadedForm({ exercise, all, restSec }: LoadedFormProps) {
  const [initial] = useState(() => (exercise ? toDraft(exercise) : emptyDraft(restSec)));
  const [draft, setDraft] = useState<ExerciseDraft>(initial);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);
  useUnsavedGuard(JSON.stringify(draft) !== JSON.stringify(initial));

  const set = (change: Partial<ExerciseDraft>) => setDraft((old) => ({ ...old, ...change }));
  const parent: Route = exercise ? { name: 'exercise', id: exercise.id } : { name: 'exercises' };
  const others = filterExercises(all, '', false).filter((other) => other.id !== exercise?.id);
  const hiddenAlternatives = all.filter((other) => other.archived && draft.alternativeIds.includes(other.id));

  const save = async () => {
    const result = validateDraft(draft, all, exercise?.id);
    setErrors(result.ok ? {} : result.errors);
    setSaveError(result.ok ? '' : Object.values(result.errors).join(' '));
    if (!result.ok) return;
    setSaving(true);
    try {
      const id = await saveExercise(result.fields, exercise?.id);
      leaveForm({ name: 'exercise', id });
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : String(error));
      setSaving(false);
    }
  };

  return (
    <Screen
      title={exercise ? 'Edit exercise' : 'Add exercise'}
      back={{ route: parent, label: exercise ? exercise.name : 'Exercises' }}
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
        <input className={inputClass} value={draft.name} onChange={(e) => set({ name: e.target.value })} />
      </Field>
      <TrackingSelect value={draft.trackingType} onChange={(trackingType) => set({ trackingType })} />
      <div className="space-y-2">
        <p className="text-sm font-medium text-slate-300">Muscle groups</p>
        <MuscleChips value={draft.muscleGroups} onChange={(muscleGroups) => set({ muscleGroups })} />
      </div>
      <Field label="Equipment">
        <input className={inputClass} value={draft.equipment} onChange={(e) => set({ equipment: e.target.value })} />
      </Field>
      <div className="space-y-2">
        {preview ? (
          <div>
            <p className="pb-2 text-sm font-medium text-slate-300">Cues preview</p>
            <div className="rounded-xl bg-slate-900 p-3"><Markdown source={draft.cues} /></div>
          </div>
        ) : (
          <Field label="Cues" hint="Markdown: - bullet, **bold**, # heading">
            <textarea
              className={`${inputClass} min-h-64`}
              value={draft.cues}
              onChange={(e) => set({ cues: e.target.value })}
            />
          </Field>
        )}
        <button type="button" className={secondaryButton} onClick={() => setPreview(!preview)}>
          {preview ? 'Edit cues' : 'Preview cues'}
        </button>
      </div>
      <Field label="Default rest (seconds)" error={errors.defaultRestSec}>
        <input
          className={inputClass}
          inputMode="numeric"
          value={draft.defaultRestSec}
          onChange={(e) => set({ defaultRestSec: e.target.value })}
        />
      </Field>
      <Field label="Video / reference link" error={errors.referenceUrl}>
        <input
          className={inputClass}
          type="url"
          inputMode="url"
          placeholder="https://"
          value={draft.referenceUrl}
          onChange={(e) => set({ referenceUrl: e.target.value })}
        />
      </Field>
      <details>
        <summary className={summaryClass}>
          Alternatives ({draft.alternativeIds.length})
        </summary>
        {others.length === 0 && <p className="text-slate-400">Add another exercise first.</p>}
        {[...others, ...hiddenAlternatives].map((other) => (
          <label key={other.id} className="flex min-h-12 items-center gap-3 py-1">
            <input
              type="checkbox"
              className="size-6 shrink-0 accent-emerald-500"
              checked={draft.alternativeIds.includes(other.id)}
              onChange={() => set({ alternativeIds: toggle(draft.alternativeIds, other.id) })}
            />
            {other.name}{other.archived && ' (archived)'}
          </label>
        ))}
      </details>
    </Screen>
  );
}
