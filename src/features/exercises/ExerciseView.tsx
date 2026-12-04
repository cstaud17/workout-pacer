import { useCallback, useState } from 'react';
import { Markdown } from '../../components/Markdown';
import { ErrorNote, primaryButton, Screen, secondaryButton } from '../../components/ui';
import { effectiveWorkSec } from '../../core/defaults';
import { TRACKING_LABELS } from '../../core/exercise';
import { formatRoute } from '../../core/route';
import { safeWebUrl } from '../../core/url';
import { setArchived } from '../../db/exercises';
import { exerciseHistory } from '../../db/sessions';
import { loadPlan } from '../../db/templates';
import { formatSet, lastReminder, lastSessionLogs, NEXT_TIME_LABELS } from '../../core/prefill';
import { useLiveQuery } from '../../db/useLiveQuery';

export function ExerciseView({ id }: { id: string }) {
  const { data: plan, error } = useLiveQuery(loadPlan);
  const data = plan?.exercises;
  const [actionError, setActionError] = useState('');
  const historyQuery = useCallback(() => exerciseHistory(id), [id]);
  const { data: history } = useLiveQuery(historyQuery);
  const last = lastSessionLogs(history ?? []);
  const reminder = lastReminder(last);
  const back = { route: { name: 'exercises' }, label: 'Exercises' } as const;
  const exercise = data?.find((candidate) => candidate.id === id);

  if (!exercise) {
    return (
      <Screen title={data ? 'Exercise not found' : 'Exercise'} back={back}>
        {error && <ErrorNote>Could not load this exercise: {error}</ErrorNote>}
      </Screen>
    );
  }

  const alternatives = data!.filter((other) => exercise.alternativeIds.includes(other.id));
  const link = exercise.referenceUrl && safeWebUrl(exercise.referenceUrl);
  const workSec = effectiveWorkSec(exercise, plan!.settings.defaultWorkSec);
  const details = [
    ['Muscles', exercise.muscleGroups.join(', ')],
    ['Equipment', exercise.equipment],
    ['Tracking', TRACKING_LABELS[exercise.trackingType]],
    ['Rest', `${exercise.defaultRestSec} s`],
    ['Set timer', workSec > 0 ? `${workSec} s` : 'None'],
  ].filter(([, value]) => value);

  const toggleArchived = () => {
    setActionError('');
    setArchived(id, !exercise.archived).catch((e: unknown) => setActionError(String(e)));
  };

  return (
    <Screen
      title={exercise.name}
      back={back}
      actions={
        <a href={formatRoute({ name: 'exercise-edit', id })} className={primaryButton}>Edit</a>
      }
    >
      {exercise.archived && <p className="rounded-xl bg-slate-800 p-3 text-slate-300">Archived</p>}
      {actionError && <ErrorNote>{actionError}</ErrorNote>}
      {exercise.cues ? <Markdown source={exercise.cues} /> : <p className="text-slate-400">No cues yet.</p>}
      {link && (
        <a href={link} target="_blank" rel="noreferrer" className={secondaryButton}>Open video / reference</a>
      )}
      {alternatives.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">Alternatives</h2>
          {alternatives.map((other) => (
            <a
              key={other.id}
              href={formatRoute({ name: 'exercise', id: other.id })}
              className="flex min-h-12 items-center rounded-xl bg-slate-900 px-4 py-2"
            >
              {other.name}{other.archived && ' (archived)'}
            </a>
          ))}
        </section>
      )}
      {last.length > 0 && (
        <section className="space-y-1 rounded-2xl bg-slate-900 p-4">
          <h2 className="font-semibold">Last time</h2>
          {last.map((log) => (
            <p key={log.id} className="text-slate-300">
              Set {log.setIndex + 1}: {formatSet(log)}{log.note && ` — ${log.note}`}
            </p>
          ))}
          {reminder && <p className="font-semibold text-amber-300">Next time: {NEXT_TIME_LABELS[reminder]}</p>}
        </section>
      )}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t border-slate-800 pt-4 text-sm">
        {details.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-slate-400">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <button type="button" className={secondaryButton} onClick={toggleArchived}>
        {exercise.archived ? 'Restore' : 'Archive'}
      </button>
    </Screen>
  );
}
