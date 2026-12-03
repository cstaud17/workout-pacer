import { useState } from 'react';
import { leaveForm } from '../../components/navigation';
import { cardClass, ErrorNote, primaryButton, Screen, secondaryButton } from '../../components/ui';
import { formatEstimate } from '../../core/estimate';
import { formatRoute } from '../../core/route';
import { activateSplit, deleteSplit, setSplitArchived } from '../../db/splits';
import { loadPlan } from '../../db/templates';
import { useLiveQuery } from '../../db/useLiveQuery';

export function SplitView({ id }: { id: string }) {
  const { data, error } = useLiveQuery(loadPlan);
  const [actionError, setActionError] = useState('');
  const back = { route: { name: 'workouts' }, label: 'Workouts' } as const;
  const split = data?.splits.find((candidate) => candidate.id === id);

  if (!data || !split) {
    return (
      <Screen title={data ? 'Split not found' : 'Split'} back={back}>
        {error && <ErrorNote>Could not load this split: {error}</ErrorNote>}
      </Screen>
    );
  }

  const templates = new Map(data.templates.map((template) => [template.id, template]));
  const run = (action: Promise<void>) => {
    setActionError('');
    action.catch((e: unknown) => setActionError(e instanceof Error ? e.message : String(e)));
  };

  return (
    <Screen
      title={split.name}
      back={back}
      actions={<a href={formatRoute({ name: 'split-edit', id })} className={primaryButton}>Edit</a>}
    >
      {split.archived && <p className="rounded-xl bg-slate-800 p-3 text-slate-300">Archived</p>}
      {split.active && <p className="text-emerald-400">Active split</p>}
      {actionError && <ErrorNote>{actionError}</ErrorNote>}
      <ol className="space-y-2">
        {split.templateIds.map((templateId, i) => {
          const template = templates.get(templateId);
          return (
            <li key={i}>
              <a href={formatRoute({ name: 'template', id: templateId })} className={cardClass}>
                <span className="block break-words font-semibold">
                  {template?.name ?? 'Missing workout'}
                  {template?.archived && <span className="text-sm text-amber-300"> Archived, skipped</span>}
                </span>
                {template && <span className="block text-sm text-slate-400">{formatEstimate(template.items)}</span>}
              </a>
            </li>
          );
        })}
      </ol>
      {!split.active && !split.archived && (
        <button type="button" className={secondaryButton} onClick={() => run(activateSplit(id))}>
          Make active
        </button>
      )}
      <button type="button" className={secondaryButton} onClick={() => run(setSplitArchived(id, !split.archived))}>
        {split.archived ? 'Restore' : 'Archive'}
      </button>
      <button
        type="button"
        className={`${secondaryButton} !text-red-300`}
        onClick={() => {
          if (!window.confirm(`Delete the split “${split.name}” for good? Its workouts stay. This can’t be undone.`)) return;
          run(deleteSplit(id).then(() => leaveForm({ name: 'workouts' })));
        }}
      >
        Delete
      </button>
    </Screen>
  );
}
