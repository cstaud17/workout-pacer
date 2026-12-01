import { useState } from 'react';
import { Markdown } from '../../components/Markdown';
import { leaveForm, useUnsavedGuard } from '../../components/navigation';
import { ErrorNote, Field, inputClass, primaryButton, Screen, secondaryButton, summaryClass } from '../../components/ui';
import { DEFAULT_REST_SEC, duplicateMessage, parseRestSec } from '../../core/exercise';
import {
  parseGuide, planImport, type ImportItem, type ImportStatus, type ParsedGuide,
} from '../../core/importGuide';
import { importExercises, listExercises, type ImportResult } from '../../db/exercises';
import { getSettings } from '../../db/settings';
import { useLiveQuery } from '../../db/useLiveQuery';
import { MuscleChips, TrackingSelect } from './ExerciseFields';

export function ImportGuide() {
  const { data: existing, error: loadError } = useLiveQuery(listExercises);
  const [text, setText] = useState('');
  const [guide, setGuide] = useState<ParsedGuide>();
  const { data: settings } = useLiveQuery(getSettings);
  const [typedRest, setRest] = useState<string>();
  const rest = typedRest ?? String(settings?.defaultRestSec ?? DEFAULT_REST_SEC);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<ImportResult>();
  useUnsavedGuard(!result && text.trim() !== '');

  const back = { route: { name: 'exercises' }, label: 'Exercises' } as const;

  if (result) {
    return (
      <Screen
        title="Import finished"
        back={back}
        actions={
          <button type="button" className={primaryButton} onClick={() => leaveForm({ name: 'exercises' })}>
            View exercises
          </button>
        }
      >
        <p role="status" className="text-lg">
          {result.added} added · {result.replaced} updated · {result.skipped} skipped
        </p>
        <p className="text-slate-400">Keep your original note until backups are available in the app.</p>
      </Screen>
    );
  }

  if (!guide) {
    const preview = () => {
      const parsed = parseGuide(text);
      setError(parsed.items.length === 0 ? 'No exercises found. Each needs a line like "Goblet squat, 3 x 8-10".' : '');
      if (parsed.items.length > 0) {
        setGuide(parsed);
        window.scrollTo(0, 0);
      }
    };
    return (
      <Screen
        title="Import guide"
        back={back}
        actions={
          <>
            {error && <ErrorNote>{error}</ErrorNote>}
            <button type="button" className={primaryButton} onClick={preview} disabled={!text.trim()}>Preview</button>
          </>
        }
      >
        <Field label="Paste your exercise guide" hint="Nothing is saved until you confirm the preview.">
          <textarea className={`${inputClass} h-[50dvh]`} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
      </Screen>
    );
  }

  const plan = planImport(guide.items, existing ?? []);
  const addCount = plan.filter((status) => status.kind === 'add').length;
  const replaceCount = plan.filter((status) => status.kind === 'exists' && status.replace).length;
  const invalid = plan.some((status) => status.kind === 'invalid');
  const restSec = parseRestSec(rest);

  const change = (index: number, update: Partial<ImportItem>) =>
    setGuide({ ...guide, items: guide.items.map((item, i) => (i === index ? { ...item, ...update } : item)) });

  const save = async () => {
    if (restSec === undefined) return;
    setSaving(true);
    setError('');
    try {
      setResult(await importExercises(guide.items, restSec));
      window.scrollTo(0, 0);
    } catch (e) {
      setError(`Nothing was imported: ${e instanceof Error ? e.message : String(e)}`);
      setSaving(false);
    }
  };

  return (
    <Screen
      title={`Review ${guide.items.length} exercises`}
      back={back}
      actions={
        <>
          {(error || loadError) && <ErrorNote>{error || loadError}</ErrorNote>}
          {invalid && <ErrorNote>Every included exercise needs a name.</ErrorNote>}
          <button
            type="button"
            className={primaryButton}
            onClick={() => void save()}
            disabled={saving || !existing || invalid || restSec === undefined || addCount + replaceCount === 0}
          >
            {addCount + replaceCount === 0
              ? 'Nothing new to import'
              : replaceCount > 0
                ? `Add ${addCount}, replace cues in ${replaceCount}`
                : `Add ${addCount} ${addCount === 1 ? 'exercise' : 'exercises'}`}
          </button>
        </>
      }
    >
      <p className="text-slate-400">Tracking, muscles and equipment are guesses. Open an exercise to correct them.</p>
      <Field
        label="Rest for all added exercises (seconds)"
        error={restSec === undefined ? 'Enter whole seconds from 0 to 3600.' : undefined}
      >
        <input className={inputClass} inputMode="numeric" value={rest} onChange={(e) => setRest(e.target.value)} />
      </Field>
      {guide.unmatched.length > 0 && (
        <section className="rounded-2xl border border-amber-700 p-4">
          <h2 className="font-semibold text-amber-300">Not imported ({guide.unmatched.length} lines)</h2>
          <ul className="mt-2 space-y-1 break-words text-sm text-slate-300">
            {guide.unmatched.map((line, i) => <li key={i}>{line}</li>)}
          </ul>
        </section>
      )}
      {guide.items.map((item, i) => (
        <ImportCard key={i} item={item} status={plan[i]!} onChange={(update) => change(i, update)} />
      ))}
      <button type="button" className={secondaryButton} onClick={() => setGuide(undefined)} disabled={saving}>
        Back to pasted text
      </button>
    </Screen>
  );
}

interface ImportCardProps {
  item: ImportItem;
  status: ImportStatus;
  onChange: (update: Partial<ImportItem>) => void;
}

function ImportCard({ item, status, onChange }: ImportCardProps) {
  return (
    <section className={`space-y-3 rounded-2xl bg-slate-900 p-4 ${item.include ? '' : 'opacity-60'}`}>
      <label className="flex min-h-12 items-center gap-3">
        <input
          type="checkbox"
          className="size-6 shrink-0 accent-emerald-500"
          checked={item.include}
          onChange={(e) => onChange({ include: e.target.checked })}
        />
        <span className="font-semibold">{item.name || 'No name'}</span>
      </label>
      {status.kind === 'repeat' && (
        <p className="text-amber-300">Same name as one above, so it will be skipped. Rename it to add it.</p>
      )}
      {status.kind === 'exists' && (
        <Field label={duplicateMessage(status.exercise)} hint="To add it separately, rename it below.">
          <select
            className={inputClass}
            value={item.replaceCues ? 'replace' : 'skip'}
            onChange={(e) => onChange({ replaceCues: e.target.value === 'replace' })}
          >
            <option value="skip">Skip it</option>
            <option value="replace">Replace its cues</option>
          </select>
        </Field>
      )}
      <details>
        <summary className={summaryClass}>Details and cues</summary>
        <div className="space-y-4 pt-2">
          <Field label="Name">
            <input className={inputClass} value={item.name} onChange={(e) => onChange({ name: e.target.value })} />
          </Field>
          <TrackingSelect value={item.trackingType} onChange={(trackingType) => onChange({ trackingType })} />
          <MuscleChips value={item.muscleGroups} onChange={(muscleGroups) => onChange({ muscleGroups })} />
          <Field label="Equipment">
            <input
              className={inputClass}
              value={item.equipment}
              onChange={(e) => onChange({ equipment: e.target.value })}
            />
          </Field>
          <Markdown source={item.cues} />
        </div>
      </details>
    </section>
  );
}
