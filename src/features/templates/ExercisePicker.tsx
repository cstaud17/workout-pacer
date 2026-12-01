import { useState } from 'react';
import { ErrorNote, inputClass, primaryButton, Screen, secondaryButton } from '../../components/ui';
import { filterExercises, toggle } from '../../core/exercise';
import type { Exercise } from '../../core/types';

interface ExercisePickerProps {
  exercises: Exercise[];
  /** Already in the workout; they can still be added again. */
  usedIds: string[];
  title?: string;
  backLabel?: string;
  addLabel?: string;
  error?: string;
  busy?: boolean;
  onCancel: () => void;
  onAdd: (exercises: Exercise[]) => void;
}

/** Pick several at once; they are added in the order tapped. */
export function ExercisePicker({
  exercises, usedIds, title = 'Pick exercises', backLabel = 'Back to workout', addLabel = 'Add', error, busy,
  onCancel, onAdd,
}: ExercisePickerProps) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const shown = filterExercises(exercises, query, false);

  const add = () => {
    const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]));
    onAdd(picked.flatMap((id) => byId.get(id) ?? []));
  };

  return (
    <Screen
      title={title}
      back={{ onClick: onCancel, label: backLabel }}
      actions={
        <>
          {error && <ErrorNote>{error}</ErrorNote>}
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className={secondaryButton} onClick={onCancel}>Cancel</button>
            <button type="button" className={primaryButton} disabled={busy || picked.length === 0} onClick={add}>
              {addLabel}{picked.length > 0 && ` ${picked.length}`}
            </button>
          </div>
        </>
      }
    >
      <p className="text-slate-400">Tap them in the order you’ll do them.</p>
      <input
        type="search"
        aria-label="Search exercises"
        placeholder="Search name, muscle or equipment"
        className={inputClass}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {shown.length === 0 && (
        <p className="py-6 text-center text-slate-400">
          {query ? 'No matches.' : 'Add exercises to your library first.'}
        </p>
      )}
      <ul className="space-y-2">
        {shown.map((exercise) => {
          const order = picked.indexOf(exercise.id) + 1;
          return (
            <li key={exercise.id}>
              <button
                type="button"
                aria-pressed={order > 0}
                onClick={() => setPicked(toggle(picked, exercise.id))}
                className={`flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left ${
                  order > 0 ? 'bg-emerald-950 ring-2 ring-emerald-500' : 'bg-slate-900'
                }`}
              >
                <span
                  className={`flex size-8 shrink-0 items-center justify-center rounded-full font-semibold ${
                    order > 0 ? 'bg-emerald-500 text-slate-950' : 'border border-slate-600'
                  }`}
                >
                  {order > 0 && order}
                </span>
                <span className="min-w-0">
                  <span className="block break-words font-semibold">{exercise.name}</span>
                  <span className="block text-sm text-slate-400">
                    {[exercise.muscleGroups.join(', '), usedIds.includes(exercise.id) && 'already in workout']
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Screen>
  );
}
