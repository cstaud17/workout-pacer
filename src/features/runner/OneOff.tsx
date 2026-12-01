import { useState } from 'react';
import { leaveForm, navigate } from '../../components/navigation';
import { unlockSound } from '../../components/sound';
import { ErrorNote, Screen } from '../../components/ui';
import { listExercises } from '../../db/exercises';
import { startSession } from '../../db/sessions';
import { useLiveQuery } from '../../db/useLiveQuery';
import { ExercisePicker } from '../templates/ExercisePicker';

/** Pick exercises and go; nothing is saved as a template unless asked at the end. */
export function OneOff() {
  const { data, error } = useLiveQuery(listExercises);
  const [startError, setStartError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!data) {
    return (
      <Screen title="One-off workout" back={{ route: { name: 'home' }, label: 'Home' }}>
        {error && <ErrorNote>Could not load exercises: {error}</ErrorNote>}
      </Screen>
    );
  }
  return (
    <ExercisePicker
      exercises={data}
      usedIds={[]}
      title="One-off workout"
      backLabel="Home"
      addLabel="Start"
      error={startError}
      busy={busy}
      onCancel={() => navigate({ name: 'home' })}
      onAdd={(picked) => {
        setBusy(true);
        setStartError('');
        unlockSound('mix').catch(() => undefined);
        startSession({ kind: 'one-off', exerciseIds: picked.map((exercise) => exercise.id) }).then(
          () => leaveForm({ name: 'workout' }),
          (e: unknown) => {
            setStartError(e instanceof Error ? e.message : String(e));
            setBusy(false);
          },
        );
      }}
    />
  );
}
