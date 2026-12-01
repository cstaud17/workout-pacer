import { useState } from 'react';
import { cardClass, ErrorNote, primaryButton, Screen, secondaryButton } from '../../components/ui';
import { formatEstimate } from '../../core/estimate';
import { formatRoute } from '../../core/route';
import { loadPlan } from '../../db/templates';
import { useLiveQuery } from '../../db/useLiveQuery';

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

export function TemplateList() {
  const { data, error } = useLiveQuery(loadPlan);
  const [archived, setArchived] = useState(false);
  const templates = data?.templates.filter((template) => template.archived === archived).sort(byName) ?? [];
  const splits = data?.splits.filter((split) => split.archived === archived).sort(byName) ?? [];
  const archivedCount = data ? [...data.templates, ...data.splits].filter((row) => row.archived).length : 0;
  const names = new Map(data?.templates.map((template) => [template.id, template.name]));

  return (
    <Screen
      title={archived ? 'Archived workouts' : 'Workouts'}
      back={{ route: { name: 'home' }, label: 'Home' }}
      actions={<a href={formatRoute({ name: 'template-new' })} className={primaryButton}>Add workout</a>}
    >
      {error && <ErrorNote>Could not load workouts: {error}</ErrorNote>}
      <section className="space-y-2">
        <h2 className="font-semibold text-slate-300">Splits</h2>
        {data && splits.length === 0 && (
          <p className="text-slate-400">
            {archived ? 'None archived.' : 'A split is your rotation, such as A → B → C. Add workouts first.'}
          </p>
        )}
        {splits.map((split) => (
          <a key={split.id} href={formatRoute({ name: 'split', id: split.id })} className={cardClass}>
            <span className="block break-words font-semibold">
              {split.name}
              {split.active && <span className="ml-2 text-sm text-emerald-400">Active</span>}
            </span>
            <span className="block text-sm text-slate-400">
              {split.templateIds.map((id) => names.get(id) ?? 'Missing').join(' → ')}
            </span>
          </a>
        ))}
        {!archived && (data?.templates.length ?? 0) > 0 && (
          <a href={formatRoute({ name: 'split-new' })} className={secondaryButton}>Add split</a>
        )}
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold text-slate-300">Workouts</h2>
        {data && templates.length === 0 && (
          <p className="text-slate-400">{archived ? 'None archived.' : 'No workouts yet.'}</p>
        )}
        {templates.map((template) => (
          <a key={template.id} href={formatRoute({ name: 'template', id: template.id })} className={cardClass}>
            <span className="block break-words font-semibold">{template.name}</span>
            <span className="block text-sm text-slate-400">
              {template.items.length} {template.items.length === 1 ? 'exercise' : 'exercises'} ·{' '}
              {formatEstimate(template.items)}
            </span>
          </a>
        ))}
      </section>
      {(archived || archivedCount > 0) && (
        <button type="button" className={secondaryButton} onClick={() => setArchived(!archived)}>
          {archived ? 'Show active' : `Show archived (${archivedCount})`}
        </button>
      )}
    </Screen>
  );
}
