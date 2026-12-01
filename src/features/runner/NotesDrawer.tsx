import { useState } from 'react';
import { Drawer } from '../../components/Drawer';
import { Markdown } from '../../components/Markdown';
import { ErrorNote, Field, inputClass, primaryButton, secondaryButton } from '../../components/ui';
import { formatSet } from '../../core/prefill';
import type { Exercise, Session, SetLog } from '../../core/types';
import { setCues } from '../../db/exercises';
import { setSessionNotes } from '../../db/sessions';

interface NotesDrawerProps {
  exercise?: Exercise;
  session: Session;
  last: SetLog[];
  onClose: () => void;
}

/** Cues, last time's numbers and notes, and notes for this workout. */
export function NotesDrawer({ exercise, session, last, onClose }: NotesDrawerProps) {
  const [draft, setDraft] = useState<string>();
  const [notes, setNotes] = useState(session.notes ?? '');
  const [error, setError] = useState('');
  const fail = (e: unknown) => setError(`Not saved: ${e instanceof Error ? e.message : String(e)}`);

  const saveCues = () => {
    if (!exercise || draft === undefined) return;
    setCues(exercise.id, draft).then(() => setDraft(undefined), fail);
  };
  const close = () => {
    const changed = draft !== undefined && draft !== exercise?.cues;
    if (!changed || window.confirm('Discard your changes to the cues?')) onClose();
  };

  return (
    <Drawer title={exercise?.name ?? 'Notes'} onClose={close}>
      {error && <ErrorNote>{error}</ErrorNote>}
      {last.length > 0 && (
        <section>
          <h3 className="font-semibold">Last time</h3>
          <ul className="text-slate-300">
            {last.map((log) => (
              <li key={log.id}>
                Set {log.setIndex + 1}: {formatSet(log)}{log.note && ` — ${log.note}`}
              </li>
            ))}
          </ul>
        </section>
      )}
      {exercise && draft === undefined && (
        <section className="space-y-3">
          <h3 className="font-semibold">Cues</h3>
          {exercise.cues ? <Markdown source={exercise.cues} /> : <p className="text-slate-400">No cues yet.</p>}
          <button type="button" className={secondaryButton} onClick={() => setDraft(exercise.cues)}>Edit cues</button>
        </section>
      )}
      {exercise && draft !== undefined && (
        <section className="space-y-3">
          <Field label="Cues">
            <textarea className={`${inputClass} min-h-48`} value={draft} onChange={(e) => setDraft(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className={secondaryButton} onClick={() => setDraft(undefined)}>Cancel</button>
            <button type="button" className={primaryButton} onClick={saveCues}>Save cues</button>
          </div>
        </section>
      )}
      <Field label="Notes for this workout">
        <textarea
          className={`${inputClass} min-h-24`}
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value);
            setSessionNotes(session.id, e.target.value).catch(fail);
          }}
        />
      </Field>
    </Drawer>
  );
}
