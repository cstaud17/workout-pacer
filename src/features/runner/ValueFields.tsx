import { useState } from 'react';
import { Stepper } from '../../components/Stepper';
import { Field, inputClass, secondaryButton } from '../../components/ui';
import type { LogValues, NextTime, Settings, TrackingType } from '../../core/types';
import { fromYards, toYards } from '../../core/units';

interface ValueFieldsProps {
  tracking: TrackingType;
  settings: Settings;
  values: LogValues;
  onChange: (values: LogValues) => void;
  /** Offer the reminder for next time, as on an exercise's last set. */
  askNextTime?: boolean;
}

type Optional = 'weight' | 'durationSec' | 'note';

/** The numbers that fit how the exercise is tracked. Extra ones can be added and removed. */
export function ValueFields({ tracking, settings, values, onChange, askNextTime }: ValueFieldsProps) {
  const [shown, setShown] = useState<Optional[]>([]);
  const set = (change: Partial<LogValues>) => onChange({ ...values, ...change });
  const usesReps = tracking === 'weight_reps' || tracking === 'reps';

  // Required ones are always there; optional ones only once added or filled in.
  const required = (field: Optional) =>
    (field === 'weight' && tracking === 'weight_reps') || (field === 'durationSec' && tracking === 'time');
  const possible = (field: Optional) =>
    field === 'note' ||
    (field === 'weight' && tracking !== 'reps') ||
    (field === 'durationSec' && (tracking === 'time' || tracking === 'distance_time'));
  const visible = (field: Optional) =>
    possible(field) && (required(field) || shown.includes(field) || values[field] !== undefined);
  const remove = (field: Optional) => {
    setShown(shown.filter((other) => other !== field));
    const { [field]: _, ...rest } = values;
    onChange(rest);
  };
  const removable = (field: Optional) => (required(field) ? undefined : () => remove(field));
  const addable = (['weight', 'durationSec', 'note'] as const).filter((field) => possible(field) && !visible(field));
  const addLabels: Record<Optional, string> = { weight: '+ Weight', durationSec: '+ Seconds', note: '+ Note' };

  return (
    <div className="space-y-3">
      {visible('weight') && (
        <Stepper
          label={`Weight (${settings.units})`}
          value={values.weight}
          step={settings.weightStep}
          decimals
          onChange={(weight) => set({ weight })}
          onRemove={removable('weight')}
        />
      )}
      {usesReps && <Stepper label="Reps" value={values.reps} step={1} onChange={(reps) => set({ reps })} />}
      {tracking === 'distance_time' && (
        <Stepper
          label="Distance (yards)"
          value={values.distance === undefined ? undefined : toYards(values.distance)}
          step={5}
          decimals
          onChange={(yards) => set({ distance: yards === undefined ? undefined : fromYards(yards) })}
        />
      )}
      {visible('durationSec') && (
        <Stepper
          label="Seconds"
          value={values.durationSec}
          step={5}
          onChange={(durationSec) => set({ durationSec })}
          onRemove={removable('durationSec')}
        />
      )}
      {visible('note') && (
        <div className="flex items-end gap-2">
          <Field label="Note for this set">
            <input className={inputClass} value={values.note ?? ''} onChange={(e) => set({ note: e.target.value })} />
          </Field>
          <button
            type="button"
            aria-label="Remove note"
            className="flex min-h-12 min-w-12 items-center justify-center text-xl text-slate-400"
            onClick={() => remove('note')}
          >
            ×
          </button>
        </div>
      )}
      {askNextTime && (
        <NextTimeChoice value={values.nextTime} onChange={(nextTime) => set({ nextTime })} />
      )}
      {addable.length > 0 && (
        <div className="flex gap-2">
          {addable.map((field) => (
            <button
              key={field}
              type="button"
              className={`${secondaryButton} !min-h-12 !px-2 !text-base`}
              onClick={() => setShown([...shown, field])}
            >
              {addLabels[field]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const CHOICES: [NextTime, string][] = [['down', '↓ Lighter'], ['same', '= Same'], ['up', '↑ Heavier']];

/** Tapping the chosen one again clears it. */
function NextTimeChoice({ value, onChange }: { value?: NextTime; onChange: (value?: NextTime) => void }) {
  return (
    <div role="group" aria-label="Next time">
      <p className="pb-1 text-sm font-medium text-slate-300">Next time</p>
      <div className="grid grid-cols-3 gap-2">
        {CHOICES.map(([choice, label]) => (
          <button
            key={choice}
            type="button"
            aria-pressed={value === choice}
            onClick={() => onChange(value === choice ? undefined : choice)}
            className={`min-h-12 rounded-xl ${value === choice ? 'bg-emerald-500 font-semibold text-slate-950' : 'bg-slate-800'}`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
