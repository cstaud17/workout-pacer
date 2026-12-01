import { useState, type ReactNode } from 'react';
import { ErrorNote, Field, inputClass, Screen } from '../../components/ui';
import { parseRestSec } from '../../core/exercise';
import { changeUnits, parseWeightStep } from '../../core/settings';
import type { Settings, Units } from '../../core/types';
import { getSettings, saveSettings } from '../../db/settings';
import { useLiveQuery } from '../../db/useLiveQuery';
import { BackupSection } from './BackupSection';
import { PhoneTest } from './PhoneTest';

export function SettingsScreen() {
  const { data, error } = useLiveQuery(getSettings);
  const [saveError, setSaveError] = useState('');

  const save = (change: Partial<Omit<Settings, 'id'>>) => {
    setSaveError('');
    saveSettings(change).catch((e: unknown) => setSaveError(`Not saved: ${String(e)}`));
  };

  return (
    <Screen title="Settings" back={{ route: { name: 'home' }, label: 'Home' }}>
      {(error || saveError) && <ErrorNote>{error || saveError}</ErrorNote>}
      {data && (
        <>
          <Section title="Workout">
            <Field label="Units" hint="Weights you already logged keep their own unit.">
              <select
                className={inputClass}
                value={data.units}
                onChange={(e) => save(changeUnits(e.target.value as Units))}
              >
                <option value="lb">Pounds (lb)</option>
                <option value="kg">Kilograms (kg)</option>
              </select>
            </Field>
            <NumberField
              label={`Weight step (${data.units})`}
              value={data.weightStep}
              parse={parseWeightStep}
              error="Enter a number up to 100, such as 2.5."
              onSave={(weightStep) => save({ weightStep })}
            />
            <NumberField
              label="Rest for new exercises (seconds)"
              value={data.defaultRestSec}
              parse={parseRestSec}
              error="Enter whole seconds from 0 to 3600."
              onSave={(defaultRestSec) => save({ defaultRestSec })}
            />
            <Switch label="Timers" on={data.timersEnabled} onChange={(timersEnabled) => save({ timersEnabled })} />
            <Switch label="Sound" on={data.sound} onChange={(sound) => save({ sound })} />
            {data.sound && (
              <Field label="Beep">
                <select
                  className={inputClass}
                  value={data.soundMode}
                  onChange={(e) => save({ soundMode: e.target.value === 'loud' ? 'loud' : 'mix' })}
                >
                  <option value="mix">With music (silent switch mutes it)</option>
                  <option value="loud">Even on silent (may pause music)</option>
                </select>
              </Field>
            )}
            {'vibrate' in navigator && (
              <Switch label="Vibration" on={data.vibrate} onChange={(vibrate) => save({ vibrate })} />
            )}
          </Section>
          <Section title="Backup">
            <BackupSection lastBackupAt={data.lastBackupAt} />
          </Section>
          <Section title="Phone test">
            <PhoneTest mode={data.soundMode ?? 'mix'} />
          </Section>
        </>
      )}
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-2xl bg-slate-900 p-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

interface NumberFieldProps {
  label: string;
  value: number;
  parse: (text: string) => number | undefined;
  error: string;
  onSave: (value: number) => void;
}

/** Saves as soon as the text is valid. Shows the saved value again when you leave the field. */
function NumberField({ label, value, parse, error, onSave }: NumberFieldProps) {
  const [typed, setTyped] = useState<string>();
  const text = typed ?? String(value);
  return (
    <Field label={label} error={parse(text) === undefined ? error : undefined}>
      <input
        className={inputClass}
        inputMode="decimal"
        value={text}
        onChange={(e) => {
          setTyped(e.target.value);
          const parsed = parse(e.target.value);
          if (parsed !== undefined) onSave(parsed);
        }}
        onBlur={() => setTyped(undefined)}
      />
    </Field>
  );
}

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex min-h-12 items-center justify-between gap-3">
      {label}
      <input
        type="checkbox"
        role="switch"
        className="size-7 shrink-0 accent-emerald-500"
        checked={on}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}
