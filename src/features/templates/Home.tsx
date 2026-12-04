import { useState } from 'react';
import { navigate } from '../../components/navigation';
import { unlockSound } from '../../components/sound';
import { ErrorNote, Field, inputClass, primaryButton, secondaryButton } from '../../components/ui';
import { formatEstimate } from '../../core/estimate';
import { formatNextUp } from '../../core/nextUp';
import { formatRoute } from '../../core/route';
import { findNext } from '../../core/split';
import { formatTarget } from '../../core/template';
import { getActiveSession, startSession } from '../../db/sessions';
import { supersetLabels } from '../../core/structure';
import { setNextIndex } from '../../db/splits';
import { loadPlan } from '../../db/templates';
import { useLiveQuery } from '../../db/useLiveQuery';

export function Home() {
  const { data, error } = useLiveQuery(loadPlan);
  const { data: active } = useLiveQuery(getActiveSession);
  const [starting, setStarting] = useState(false);
  const [actionError, setActionError] = useState('');
  const next = data && findNext(data.splits, data.templates);
  const exerciseNames = new Map(data?.exercises.map((exercise) => [exercise.id, exercise.name]));
  const tracking = new Map(data?.exercises.map((exercise) => [exercise.id, exercise.trackingType]));
  const trackingOf = (id: string) => tracking.get(id) ?? 'weight_reps';
  const templates = new Map(data?.templates.map((template) => [template.id, template]));

  const warmups = next?.template.items.filter((item) => item.warmup) ?? [];
  const labels = supersetLabels(next?.template.items ?? []);

  const changeNext = (index: number) => {
    if (!next) return;
    setActionError('');
    setNextIndex(next.split.id, index).catch((e: unknown) => setActionError(String(e)));
  };

  const start = () => {
    if (!next) return;
    setStarting(true);
    setActionError('');
    unlockSound('mix').catch(() => undefined);
    // Asks the browser not to clear workout data when space runs low.
    navigator.storage?.persist?.().catch(() => undefined);
    startSession({
      kind: 'template', templateId: next.template.id, splitId: next.split.id, slotIndex: next.index,
    }).then(
      () => navigate({ name: 'workout' }),
      (e: unknown) => {
        setActionError(e instanceof Error ? e.message : String(e));
        setStarting(false);
      },
    );
  };

  return (
    <>
      <header className="flex items-center justify-between text-sm font-medium text-slate-400">
        Workout Pacer
        <a href={formatRoute({ name: 'settings' })} className="-mr-2 flex min-h-12 items-center px-2 text-base text-emerald-400">
          Settings
        </a>
      </header>
      <main className="flex flex-1 flex-col justify-center space-y-4 py-6">
        <h1 className="break-words text-center text-4xl font-bold">{formatNextUp(next?.template.name)}</h1>
        {(error || actionError) && <ErrorNote>{error || actionError}</ErrorNote>}
        {data && !next && (
          <p className="text-center text-slate-400">
            {data.templates.length === 0
              ? 'Create a workout, then put it in a split.'
              : 'Create a split, or make one active, under Workouts.'}
          </p>
        )}
        {next && (
          <>
            <p className="text-center text-slate-300">
              {next.split.name} · {formatEstimate(next.template.items)}
            </p>
            <ol className="space-y-1 rounded-2xl bg-slate-900 p-4">
              {warmups.length > 0 && (
                <li className="text-slate-400">
                  Warm-up: {warmups.length} {warmups.length === 1 ? 'exercise' : 'exercises'}
                </li>
              )}
              {next.template.items.filter((item) => !item.warmup).map((item) => (
                <li key={item.id} className="flex justify-between gap-4">
                  <span className="min-w-0 break-words">
                    {labels[item.id] && <span className="mr-2 text-emerald-300">{labels[item.id]}</span>}
                    {exerciseNames.get(item.exerciseId) ?? 'Missing exercise'}
                  </span>
                  <span className="shrink-0 text-sm text-slate-400">{formatTarget(item, trackingOf(item.exerciseId))}</span>
                </li>
              ))}
            </ol>
            <Field label="Change next">
              <select className={inputClass} value={next.index} onChange={(e) => changeNext(Number(e.target.value))}>
                {next.split.templateIds.map((id, i) => {
                  const template = templates.get(id);
                  if (!template || template.archived) return null;
                  return <option key={i} value={i}>{i + 1}. {template.name}</option>;
                })}
              </select>
            </Field>
          </>
        )}
      </main>
      <nav className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <a href={formatRoute({ name: 'workouts' })} className={secondaryButton}>Workouts</a>
          <a href={formatRoute({ name: 'exercises' })} className={secondaryButton}>Exercises</a>
        </div>
        {active === null && (
          <a href={formatRoute({ name: 'one-off' })} className={secondaryButton}>One-off workout</a>
        )}
        {active && (
          <>
            <a href={formatRoute({ name: 'workout-end' })} className={secondaryButton}>End workout</a>
            <a href={formatRoute({ name: 'workout' })} className={primaryButton}>Resume {active.title}</a>
          </>
        )}
        {active === null && next && (
          <button type="button" className={primaryButton} disabled={starting} onClick={start}>
            Start {next.template.name}
          </button>
        )}
      </nav>
    </>
  );
}
