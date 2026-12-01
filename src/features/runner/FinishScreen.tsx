import { useState } from 'react';
import { leaveForm } from '../../components/navigation';
import { ErrorNote, Field, inputClass, primaryButton, Screen, secondaryButton } from '../../components/ui';
import { itemsToSave } from '../../core/runner';
import { formatClock } from '../../core/timer';
import { validateTemplate, toItemDraft } from '../../core/template';
import type { RunnerState } from '../../core/types';
import { finishSession, setSessionNotes, type RunnerData } from '../../db/sessions';
import { loadPlan, saveTemplate } from '../../db/templates';

interface FinishScreenProps {
  data: RunnerData;
  state: RunnerState;
  /** Ending early can be called off; otherwise there is nothing left to do. */
  onBack?: () => void;
  onMenu: () => void;
  onDiscard: () => void;
}

export function FinishScreen({ data, state, onBack, onMenu, onDiscard }: FinishScreenProps) {
  const { session, logs, exercises } = data;
  const [endedAt] = useState(() => Date.now());
  const [notes, setNotes] = useState(session.notes ?? '');
  const [templateName, setTemplateName] = useState('');
  const [savedAs, setSavedAs] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const oneOff = session.templateId === undefined;
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e));

  const saveAsTemplate = async () => {
    setError('');
    try {
      const { templates } = await loadPlan();
      const result = validateTemplate(templateName, itemsToSave(session).map(toItemDraft), exercises, templates);
      if (!result.ok) {
        setError(result.errors.name ?? 'This workout can’t be saved.');
        return;
      }
      await saveTemplate(result.fields);
      setSavedAs(result.fields.name);
    } catch (e) {
      fail(e);
    }
  };

  const finish = async () => {
    setBusy(true);
    setError('');
    try {
      await finishSession(session.id);
      leaveForm({ name: 'home' });
    } catch (e) {
      fail(e);
      setBusy(false);
    }
  };

  return (
    <Screen
      title={onBack ? 'End workout?' : 'Workout done'}
      back={onBack ? { onClick: onBack, label: 'Keep going' } : { onClick: onMenu, label: 'Sets and exercises' }}
      actions={
        <>
          {error && <ErrorNote>{error}</ErrorNote>}
          <button
            type="button"
            className={primaryButton}
            disabled={busy || logs.length === 0}
            onClick={() => void finish()}
          >
            Finish workout
          </button>
        </>
      }
    >
      <p className="text-3xl font-bold">{formatClock((endedAt - session.startedAt) / 1000)}</p>
      <p className="text-slate-300">
        {session.title ?? 'Workout'} · {logs.length} of {state.steps.length} sets logged
      </p>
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
      {oneOff && !savedAs && (
        <section className="space-y-3 rounded-2xl bg-slate-900 p-4">
          <Field label="Save as a workout (optional)">
            <input
              className={inputClass}
              placeholder="Name"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
            />
          </Field>
          <button
            type="button"
            className={secondaryButton}
            disabled={!templateName.trim()}
            onClick={() => void saveAsTemplate()}
          >
            Save workout
          </button>
        </section>
      )}
      {savedAs && <p role="status" className="text-emerald-400">Saved as “{savedAs}”.</p>}
      {logs.length === 0 && <p className="text-amber-300">No sets are logged, so this can only be discarded.</p>}
      <button type="button" className={`${secondaryButton} !text-red-300`} onClick={onDiscard}>Discard workout</button>
    </Screen>
  );
}
