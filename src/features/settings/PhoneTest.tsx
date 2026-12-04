import { useEffect, useState } from 'react';
import { ErrorNote, secondaryButton } from '../../components/ui';
import { beep, unlockSound, type SoundMode } from '../../components/sound';
import { useWakeLock, type WakeLockStatus } from '../../components/useWakeLock';

const STATUS: Record<WakeLockStatus, string> = {
  off: 'Off',
  on: 'On: the screen should stay awake',
  released: 'The phone turned it off',
  unsupported: 'This phone does not support it',
  failed: 'The phone refused (Low Power Mode can cause this)',
};

/** Finds out what this phone allows before the workout runner relies on it. */
export function PhoneTest({ mode }: { mode: SoundMode }) {
  const [awake, setAwake] = useState(false);
  const [since, setSince] = useState(0);
  const [beepAt, setBeepAt] = useState<number>();
  const [now, setNow] = useState(0);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const status = useWakeLock(awake);

  const play = () => {
    beep(mode).then(
      (played) => setError(played ? '' : 'The phone didn’t play the beep.'),
      (e: unknown) => setError(String(e)),
    );
  };

  // Only redraws; the beep time itself is a timestamp.
  useEffect(() => {
    if (!awake && beepAt === undefined) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (beepAt !== undefined && current >= beepAt) {
        setBeepAt(undefined);
        const late = Math.round((current - beepAt) / 1000);
        setResult(late > 1 ? `Beep ran ${late} s late: the app was paused.` : 'Beep ran on time.');
        play();
      }
    }, 250);
    return () => clearInterval(timer);
  }, [awake, beepAt, mode]);

  const startDelayed = () => {
    setError('');
    setResult('');
    unlockSound(mode).catch((e: unknown) => setError(String(e)));
    setNow(Date.now());
    setBeepAt(Date.now() + 10_000);
  };

  return (
    <>
      {error && <ErrorNote>{error}</ErrorNote>}
      <button type="button" className={secondaryButton} onClick={() => void unlockSound(mode).then(play)}>Play beep</button>
      <button type="button" className={secondaryButton} disabled={beepAt !== undefined} onClick={startDelayed}>
        {beepAt === undefined ? 'Beep in 10 seconds' : `Beep in ${Math.max(0, Math.ceil((beepAt - now) / 1000))} s`}
      </button>
      {result && <p role="status" className="text-sm text-slate-300">{result}</p>}
      <button
        type="button"
        className={secondaryButton}
        aria-pressed={awake}
        onClick={() => {
          setSince(Date.now());
          setNow(Date.now());
          setAwake(!awake);
        }}
      >
        {awake ? 'Stop keeping screen on' : 'Keep screen on'}
      </button>
      <p role="status" className="text-sm text-slate-300">
        {STATUS[status]}
        {awake && ` · ${Math.max(0, Math.floor((now - since) / 1000))} s`}
      </p>
    </>
  );
}
