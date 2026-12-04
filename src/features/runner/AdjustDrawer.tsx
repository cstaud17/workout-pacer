import { useState } from 'react';
import { Drawer } from '../../components/Drawer';
import { Stepper } from '../../components/Stepper';
import { ErrorNote, primaryButton } from '../../components/ui';
import type { TemplateItem } from '../../core/types';
import { adjustTiming } from '../../db/sessions';

interface AdjustDrawerProps {
  sessionId: string;
  item: TemplateItem;
  /** Sets lined up for it now, which can differ from the plan. */
  setCount: number;
  name: string;
  /** The saved workout this session came from, if it still exists. */
  workoutName?: string;
  onClose: () => void;
}

/** Quick timing changes in the gym, for this workout and optionally for good. */
export function AdjustDrawer({ sessionId, item, setCount, name, workoutName, onClose }: AdjustDrawerProps) {
  const [sets, setSets] = useState<number | undefined>(setCount);
  const [workSec, setWorkSec] = useState<number | undefined>(item.workSec);
  const [restSec, setRestSec] = useState<number | undefined>(item.restSec);
  const [inWorkout, setInWorkout] = useState(workoutName !== undefined);
  const [everywhere, setEverywhere] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const checkbox = 'size-6 shrink-0 accent-emerald-500';

  const save = () => {
    setBusy(true);
    setError('');
    adjustTiming(sessionId, {
      itemId: item.id,
      workSec: Math.min(3600, Math.round(workSec ?? 0)),
      restSec: Math.min(3600, Math.round(restSec ?? 0)),
      sets: Math.min(30, Math.max(1, Math.round(sets ?? 1))),
      inWorkout,
      everywhere,
    }).then(onClose, (e: unknown) => {
      setError(`Not saved: ${e instanceof Error ? e.message : String(e)}`);
      setBusy(false);
    });
  };

  return (
    <Drawer title={name} onClose={onClose}>
      {error && <ErrorNote>{error}</ErrorNote>}
      <Stepper label="Sets" value={sets} step={1} onChange={setSets} />
      <Stepper label="Set timer (seconds, blank for none)" value={workSec || undefined} step={15} onChange={setWorkSec} />
      <Stepper label="Rest (seconds)" value={restSec} step={15} onChange={setRestSec} />
      <p className="text-sm text-slate-400">Changes the rest of this workout, including a timer that is running. Sets you’ve done are always kept.</p>
      {workoutName && (
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" className={checkbox} checked={inWorkout || everywhere} disabled={everywhere} onChange={(e) => setInWorkout(e.target.checked)} />
          Also save to {workoutName}
        </label>
      )}
      <label className="flex min-h-12 items-center gap-3">
        <input type="checkbox" className={checkbox} checked={everywhere} onChange={(e) => setEverywhere(e.target.checked)} />
        Use this timer and rest for this exercise in every workout
      </label>
      <button type="button" className={primaryButton} disabled={busy} onClick={save}>Save</button>
    </Drawer>
  );
}
