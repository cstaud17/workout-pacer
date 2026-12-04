import { useState } from 'react';
import { Drawer } from '../../components/Drawer';
import { ErrorNote, primaryButton, secondaryButton } from '../../components/ui';
import { formatSet } from '../../core/prefill';
import { findStep } from '../../core/runner';
import { supersetLabels } from '../../core/structure';
import { formatTarget } from '../../core/template';
import type { LogValues, RunnerState, SetLog } from '../../core/types';
import { editLog, type RunnerAction, type RunnerData } from '../../db/sessions';
import { ValueFields } from './ValueFields';

interface WorkoutDrawerProps {
  data: RunnerData;
  state: RunnerState;
  onAct: (action: RunnerAction) => void;
  onEnd: () => void;
  onDiscard: () => void;
  onClose: () => void;
}

/** Everything that isn't the current set: skip, add, fix, end. */
export function WorkoutDrawer({ data, state, onAct, onEnd, onDiscard, onClose }: WorkoutDrawerProps) {
  const [editing, setEditing] = useState<SetLog>();
  const labels = supersetLabels(data.session.plannedItems);
  const currentItem = findStep(state, state.current)?.itemId;
  const names = new Map(data.exercises.map((exercise) => [exercise.id, exercise.name]));
  const small = `${secondaryButton} !min-h-12 !px-2 !text-base`;

  if (editing) {
    return (
      <EditSet
        log={editing}
        name={names.get(editing.exerciseId) ?? 'Exercise'}
        data={data}
        state={state}
        onClose={() => setEditing(undefined)}
      />
    );
  }

  return (
    <Drawer title="Workout" onClose={onClose}>
      <ol className="space-y-3">
        {data.session.plannedItems.map((item) => {
          const steps = state.steps.filter((step) => step.itemId === item.id);
          const doneCount = steps.filter((step) => state.done.includes(step.key)).length;
          const skipped = state.skipped.includes(item.id);
          const logs = data.logs.filter((log) => log.itemId === item.id).sort((a, b) => a.setIndex - b.setIndex);
          return (
            <li key={item.id} className="space-y-2 rounded-2xl bg-slate-950 p-3">
              <p className="break-words font-semibold">
                {labels[item.id] && <span className="mr-2 text-emerald-300">{labels[item.id]}</span>}
                {names.get(item.exerciseId) ?? 'Missing exercise'}
                {item.warmup && <span className="text-sm font-normal text-slate-400"> · warm-up</span>}
              </p>
              <p className="text-sm text-slate-400">
                {formatTarget(item, state.tracking[item.exerciseId] ?? 'weight_reps')} · {doneCount} of {steps.length} done{skipped && ' · skipped'}
              </p>
              {logs.map((log) => (
                <button key={log.id} type="button" className={small} onClick={() => setEditing(log)}>
                  Set {log.setIndex + 1}: {formatSet(log)} ✎
                </button>
              ))}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  className={small}
                  disabled={!skipped && doneCount === steps.length}
                  onClick={() => onAct({ type: skipped ? 'restoreItem' : 'skipItem', itemId: item.id })}
                >
                  {skipped ? 'Restore' : 'Skip'}
                </button>
                <button type="button" className={small} onClick={() => onAct({ type: 'addSet', itemId: item.id })}>
                  Add set
                </button>
                <button
                  type="button"
                  className={small}
                  disabled={doneCount === steps.length || item.id === currentItem}
                  onClick={() => {
                    onAct({ type: 'doNext', itemId: item.id });
                    onClose();
                  }}
                >
                  Do next
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        className={secondaryButton}
        onClick={() => onAct({ type: 'timers', on: !state.timersEnabled })}
      >
        Timers: {state.timersEnabled ? 'on' : 'off'}
      </button>
      <button type="button" className={secondaryButton} onClick={onEnd}>End workout</button>
      <button type="button" className={`${secondaryButton} !text-red-300`} onClick={onDiscard}>Discard workout</button>
    </Drawer>
  );
}

export interface EditSetProps {
  log: SetLog;
  name: string;
  data: RunnerData;
  state: RunnerState;
  onClose: () => void;
}

export function EditSet({ log, name, data, state, onClose }: EditSetProps) {
  const [values, setValues] = useState<LogValues>(log);
  const [error, setError] = useState('');
  return (
    <Drawer title={`${name}, set ${log.setIndex + 1}`} onClose={onClose}>
      {error && <ErrorNote>{error}</ErrorNote>}
      <ValueFields
        tracking={state.tracking[log.exerciseId] ?? 'weight_reps'}
        settings={data.settings}
        values={values}
        onChange={setValues}
        askNextTime
      />
      <button
        type="button"
        className={primaryButton}
        onClick={() => editLog(log.id, values).then(onClose, (e: unknown) => setError(String(e)))}
      >
        Save changes
      </button>
    </Drawer>
  );
}
