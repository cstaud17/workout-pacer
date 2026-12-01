import { useState } from 'react';
import { ErrorNote, inputClass, primaryButton, Screen, secondaryButton } from '../../components/ui';
import { filterExercises, TRACKING_LABELS } from '../../core/exercise';
import { formatRoute } from '../../core/route';
import { listExercises } from '../../db/exercises';
import { useLiveQuery } from '../../db/useLiveQuery';

export function ExerciseList() {
  const { data, error } = useLiveQuery(listExercises);
  const [query, setQuery] = useState('');
  const [archived, setArchived] = useState(false);
  const shown = filterExercises(data ?? [], query, archived);
  const archivedCount = data?.filter((exercise) => exercise.archived).length ?? 0;

  return (
    <Screen
      title={archived ? 'Archived exercises' : 'Exercises'}
      back={{ route: { name: 'home' }, label: 'Home' }}
      actions={
        <a href={formatRoute({ name: 'exercise-new' })} className={primaryButton}>Add exercise</a>
      }
    >
      {error && <ErrorNote>Could not load exercises: {error}</ErrorNote>}
      <input
        type="search"
        aria-label="Search exercises"
        placeholder="Search name, muscle or equipment"
        className={inputClass}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {data && shown.length === 0 && (
        <p className="py-6 text-center text-slate-400">
          {query ? 'No matches.' : archived ? 'Nothing archived.' : 'No exercises yet. Add one, or import your guide.'}
        </p>
      )}
      <ul className="space-y-2">
        {shown.map((exercise) => (
          <li key={exercise.id}>
            <a
              href={formatRoute({ name: 'exercise', id: exercise.id })}
              className="block min-h-14 rounded-2xl bg-slate-900 px-4 py-3 active:bg-slate-800"
            >
              <span className="block break-words font-semibold">{exercise.name}</span>
              <span className="block text-sm text-slate-400">
                {[exercise.muscleGroups.join(', '), exercise.equipment, TRACKING_LABELS[exercise.trackingType]]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </a>
          </li>
        ))}
      </ul>
      {(archived || archivedCount > 0) && (
        <button type="button" className={secondaryButton} onClick={() => setArchived(!archived)}>
          {archived ? 'Show active' : `Show archived (${archivedCount})`}
        </button>
      )}
      <a href={formatRoute({ name: 'exercise-import' })} className={secondaryButton}>Import guide</a>
    </Screen>
  );
}
