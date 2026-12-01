// Controls shared by the edit form and the import preview.
import { MUSCLE_GROUPS, toggle, TRACKING_LABELS } from '../../core/exercise';
import type { TrackingType } from '../../core/types';
import { Chips, Field, inputClass } from '../../components/ui';

interface TrackingSelectProps {
  value: TrackingType;
  onChange: (value: TrackingType) => void;
}

export function TrackingSelect({ value, onChange }: TrackingSelectProps) {
  return (
    <Field label="Tracking">
      <select className={inputClass} value={value} onChange={(e) => onChange(e.target.value as TrackingType)}>
        {Object.entries(TRACKING_LABELS).map(([type, label]) => (
          <option key={type} value={type}>{label}</option>
        ))}
      </select>
    </Field>
  );
}

interface MuscleChipsProps {
  value: string[];
  onChange: (value: string[]) => void;
}

export function MuscleChips({ value, onChange }: MuscleChipsProps) {
  const options = [...new Set([...MUSCLE_GROUPS, ...value])];
  return (
    <Chips
      label="Muscle groups"
      options={options}
      selected={value}
      onToggle={(group) => onChange(toggle(value, group))}
    />
  );
}
