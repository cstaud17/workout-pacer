import { useState } from 'react';
import { leaveForm, navigate } from '../../components/navigation';
import { cardClass, ErrorNote, primaryButton, Screen, secondaryButton } from '../../components/ui';
import { formatEstimate } from '../../core/estimate';
import { formatRoute } from '../../core/route';
import { formatTarget, formatTiming } from '../../core/template';
import { copyTemplate, deleteTemplate, loadPlan, setTemplateArchived } from '../../db/templates';
import { useLiveQuery } from '../../db/useLiveQuery';

export function TemplateView({ id }: { id: string }) {
  const { data, error } = useLiveQuery(loadPlan);
  const [actionError, setActionError] = useState('');
  const back = { route: { name: 'workouts' }, label: 'Workouts' } as const;
  const template = data?.templates.find((candidate) => candidate.id === id);

  if (!data || !template) {
    return (
      <Screen title={data ? 'Workout not found' : 'Workout'} back={back}>
        {error && <ErrorNote>Could not load this workout: {error}</ErrorNote>}
      </Screen>
    );
  }

  const exercises = new Map(data.exercises.map((exercise) => [exercise.id, exercise]));
  const run = (action: Promise<void>) => {
    setActionError('');
    action.catch((e: unknown) => setActionError(e instanceof Error ? e.message : String(e)));
  };

  const remove = () => {
    const inSplits = data.splits.filter((split) => split.templateIds.includes(id)).map((split) => split.name);
    const where = inSplits.length > 0 ? ` It will also be taken out of ${inSplits.join(', ')}.` : '';
    if (!window.confirm(`Delete “${template.name}” for good?${where} Past workouts keep their records. This can’t be undone.`)) {
      return;
    }
    run(deleteTemplate(id).then(() => leaveForm({ name: 'workouts' })));
  };

  return (
    <Screen
      title={template.name}
      back={back}
      actions={<a href={formatRoute({ name: 'template-edit', id })} className={primaryButton}>Edit</a>}
    >
      {template.archived && <p className="rounded-xl bg-slate-800 p-3 text-slate-300">Archived</p>}
      {actionError && <ErrorNote>{actionError}</ErrorNote>}
      <p className="text-slate-300">{formatEstimate(template.items)}</p>
      <ol className="space-y-2">
        {template.items.map((item) => {
          const exercise = exercises.get(item.exerciseId);
          return (
            <li key={item.id}>
              <a href={formatRoute({ name: 'exercise', id: item.exerciseId })} className={cardClass}>
                <span className="block break-words font-semibold">
                  {exercise?.name ?? 'Missing exercise'}
                  {exercise?.archived && <span className="text-sm text-amber-300"> Archived</span>}
                </span>
                <span className="block text-sm text-slate-400">
                  {formatTarget(item, exercise?.trackingType ?? 'weight_reps')} · {formatTiming(item)}{item.priority === 'optional' && ' · optional'}
                </span>
              </a>
            </li>
          );
        })}
      </ol>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          className={secondaryButton}
          onClick={() => run(copyTemplate(id).then((copyId) => navigate({ name: 'template', id: copyId })))}
        >
          Duplicate
        </button>
        <button
          type="button"
          className={secondaryButton}
          onClick={() => run(setTemplateArchived(id, !template.archived))}
        >
          {template.archived ? 'Restore' : 'Archive'}
        </button>
      </div>
      <button type="button" className={`${secondaryButton} !text-red-300`} onClick={remove}>Delete</button>
    </Screen>
  );
}
