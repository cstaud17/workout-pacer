import { useState } from 'react';
import { Stepper } from '../../components/Stepper';
import { Field, inputClass, secondaryButton } from '../../components/ui';
import type { LogValues, Settings, TrackingType } from '../../core/types';
import { fromYards, toYards } from '../../core/units';

interface ValueFieldsProps {
  tracking: TrackingType;
  settings: Settings;
  values: LogValues;
  onChange: (values: LogValues) => void;
}

/** The numbers that fit how the exercise is tracked, plus a note. */
export function ValueFields({ tracking, settings, values, onChange }: ValueFieldsProps) {
  const [showWeight, setShowWeight] = useState(false);
  const [showNote, setShowNote] = useState(false);
  const set = (change: Partial<LogValues>) => onChange({ ...values, ...change });
  const weightAlways = tracking === 'weight_reps';
  const weightPossible = tracking !== 'reps';

  return (
    <div className="space-y-3">
      {weightPossible && (weightAlways || showWeight || values.weight !== undefined) && (
        <Stepper
          label={`Weight (${settings.units})`}
          value={values.weight}
          step={settings.weightStep}
          decimals
          onChange={(weight) => set({ weight })}
        />
      )}
      {(tracking === 'weight_reps' || tracking === 'reps') && (
        <Stepper label="Reps" value={values.reps} step={1} onChange={(reps) => set({ reps })} />
      )}
      {tracking === 'distance_time' && (
        <Stepper
          label="Distance (yards)"
          value={values.distance === undefined ? undefined : toYards(values.distance)}
          step={5}
          decimals
          onChange={(yards) => set({ distance: yards === undefined ? undefined : fromYards(yards) })}
        />
      )}
      {(tracking === 'time' || tracking === 'distance_time') && (
        <Stepper label="Seconds" value={values.durationSec} step={5} onChange={(durationSec) => set({ durationSec })} />
      )}
      {(showNote || values.note !== undefined) && (
        <Field label="Note for this set">
          <input
            className={inputClass}
            value={values.note ?? ''}
            onChange={(e) => set({ note: e.target.value })}
          />
        </Field>
      )}
      <div className="flex gap-2">
        {weightPossible && !weightAlways && !showWeight && values.weight === undefined && (
          <button type="button" className={`${secondaryButton} !text-base`} onClick={() => setShowWeight(true)}>
            + Weight
          </button>
        )}
        {!showNote && values.note === undefined && (
          <button type="button" className={`${secondaryButton} !text-base`} onClick={() => setShowNote(true)}>
            + Note
          </button>
        )}
      </div>
    </div>
  );
}
