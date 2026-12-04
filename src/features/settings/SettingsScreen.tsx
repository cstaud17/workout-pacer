import { useState, type ReactNode } from 'react';
import { ErrorNote, Field, inputClass, Screen, secondaryButton } from '../../components/ui';
import { parseRestSec } from '../../core/exercise';
import { changeUnits, parseWeightStep } from '../../core/settings';
import type { Settings, Units } from '../../core/types';
import { applyEverywhere, getSettings, saveSettings } from '../../db/settings';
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
              label="Default rest (seconds)"
              value={data.defaultRestSec}
              parse={parseRestSec}
              error="Enter whole seconds from 0 to 3600."
              onSave={(defaultRestSec) => save({ defaultRestSec })}
            />
            <ApplyButton
              label={`Use ${data.defaultRestSec} s rest everywhere`}
              question={`Set rest to ${data.defaultRestSec} seconds for every exercise and workout? This replaces any you set yourself.`}
              apply={() => applyEverywhere('rest', data.defaultRestSec)}
            />
            <NumberField
              label="Default set timer (seconds, 0 for none)"
              value={data.defaultWorkSec}
              parse={parseRestSec}
              error="Enter whole seconds from 0 to 3600."
              onSave={(defaultWorkSec) => save({ defaultWorkSec })}
            />
            <ApplyButton
              label={data.defaultWorkSec > 0 ? `Use ${data.defaultWorkSec} s set timer everywhere` : 'Remove set timers everywhere'}
              question={`${
                data.defaultWorkSec > 0
                  ? `Set the set timer to ${data.defaultWorkSec} seconds`
                  : 'Remove the set timer'
              } for every exercise and workout? This replaces any you set yourself. Timed exercises, such as planks, keep theirs.`}
              apply={() => applyEverywhere('work', data.defaultWorkSec)}
            />
            <Switch label="Timers" on={data.timersEnabled} onChange={(timersEnabled) => save({ timersEnabled })} />
            <Switch
              label="Start set timers when rest ends"
              on={data.autoStart ?? false}
              onChange={(autoStart) => save({ autoStart })}
            />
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

interface ApplyButtonProps {
  label: string;
  question: string;
  apply: () => Promise<void>;
}

function ApplyButton({ label, question, apply }: ApplyButtonProps) {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const run = () => {
    setMessage('');
    setError('');
    if (!window.confirm(question)) return;
    apply().then(() => setMessage('Done.'), (e: unknown) => setError(`Nothing was changed: ${String(e)}`));
  };
  return (
    <div className="space-y-2">
      <button type="button" className={`${secondaryButton} !text-base`} onClick={run}>{label}</button>
      {message && <p role="status" className="text-sm text-emerald-400">{message}</p>}
      {error && <ErrorNote>{error}</ErrorNote>}
    </div>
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
