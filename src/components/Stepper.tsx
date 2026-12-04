import { useState } from 'react';

interface StepperProps {
  label: string;
  value: number | undefined;
  step: number;
  decimals?: boolean;
  onChange: (value: number | undefined) => void;
  /** Shows a × that takes this measurement out of the log. */
  onRemove?: () => void;
}

/** Big − and + with a number that can also be typed. */
export function Stepper({ label, value, step, decimals, onChange, onRemove }: StepperProps) {
  const [typed, setTyped] = useState<string>();
  const button = 'min-h-14 min-w-14 rounded-2xl bg-slate-800 text-2xl font-bold active:bg-slate-700';

  const bump = (by: number) => {
    setTyped(undefined);
    onChange(Math.max(0, Math.round(((value ?? 0) + by) * 100) / 100));
  };

  return (
    <div role="group" aria-label={label}>
      <div className={`flex items-center justify-between ${onRemove ? '' : 'pb-1'}`}>
        <p className="text-sm font-medium text-slate-300">{label}</p>
        {onRemove && (
          <button
            type="button"
            aria-label={`Remove ${label}`}
            className="-mr-2 flex min-h-12 min-w-12 items-center justify-center text-xl text-slate-400"
            onClick={onRemove}
          >
            ×
          </button>
        )}
      </div>
      <div className="flex gap-2">
        <button type="button" aria-label={`Less ${label}`} className={button} onClick={() => bump(-step)}>−</button>
        <input
          aria-label={label}
          inputMode={decimals ? 'decimal' : 'numeric'}
          className="min-h-14 w-full min-w-0 rounded-2xl border border-slate-700 bg-slate-950 text-center text-2xl font-bold"
          placeholder="—"
          value={typed ?? (value === undefined ? '' : String(value))}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const text = e.target.value.trim().replace(',', '.');
            if (!(decimals ? /^\d{0,5}(\.\d{0,2})?$/ : /^\d{0,5}$/).test(text)) return;
            setTyped(text);
            onChange(text === '' || text === '.' ? undefined : Number(text));
          }}
          onBlur={() => setTyped(undefined)}
        />
        <button type="button" aria-label={`More ${label}`} className={button} onClick={() => bump(step)}>+</button>
      </div>
    </div>
  );
}
