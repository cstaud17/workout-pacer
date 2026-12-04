import { useEffect, useRef, useState } from 'react';
import { leaveForm, navigate } from '../../components/navigation';
import { beep, unlockSound } from '../../components/sound';
import { ErrorNote, primaryButton, Screen, secondaryButton } from '../../components/ui';
import { useWakeLock } from '../../components/useWakeLock';
import { formatSet, lastReminder, lastSessionLogs, NEXT_TIME_LABELS } from '../../core/prefill';
import { canPause, findStep, pausedOr, startIsOptional, startsAutomatically } from '../../core/runner';
import { formatRoute } from '../../core/route';
import { supersetLabels } from '../../core/structure';
import { formatTarget, formatTiming } from '../../core/template';
import { dueAlert, formatClock, secondsLeft } from '../../core/timer';
import type { LogValues, PendingLog, RunnerState, SetLog } from '../../core/types';
import { act, discardSession, loadRunner, rememberAutoStart, type RunnerAction, type RunnerData } from '../../db/sessions';
import { useLiveQuery } from '../../db/useLiveQuery';
import { loadPlan } from '../../db/templates';
import { AdjustDrawer } from './AdjustDrawer';
import { FinishScreen } from './FinishScreen';
import { NotesDrawer } from './NotesDrawer';
import { ValueFields } from './ValueFields';
import { EditSet, WorkoutDrawer } from './WorkoutDrawer';

const homeBack = { route: { name: 'home' }, label: 'Home' } as const;
const restButton = 'min-h-14 min-w-16 rounded-2xl bg-slate-800 text-lg font-semibold active:bg-slate-700';
/** Up to three share a row, so they are tighter than the usual buttons. */
const actionButton = (main: boolean) => `${main ? primaryButton : secondaryButton} flex-1 !px-2`;
/** A second tap this soon is a double tap, not a decision about the next screen. */
const DOUBLE_TAP_MS = 400;

export function Runner({ ending }: { ending: boolean }) {
  const { data, error } = useLiveQuery(loadRunner);
  if (!data?.session.runnerState) {
    return (
      <Screen title={data === null ? 'No open workout' : 'Workout'} back={homeBack}>
        {error && <ErrorNote>Could not load the workout: {error}</ErrorNote>}
      </Screen>
    );
  }
  return <ActiveRunner key={data.session.id} data={data} state={data.session.runnerState} ending={ending} />;
}

/** Redraws, sounds alerts and moves on after rest. All times come from saved timestamps. */
function useClock(data: RunnerData, state: RunnerState, onTick: () => void, onFlash: () => void): number {
  const [now, setNow] = useState(() => Date.now());
  const latest = useRef({ data, state, onTick, onFlash });
  latest.current = { data, state, onTick, onFlash };

  useEffect(() => {
    let before = Date.now();
    const look = () => {
      const current = Date.now();
      const { data: { settings }, state: { phase }, onTick: tick, onFlash } = latest.current;
      const running = (phase.kind === 'rest' || phase.kind === 'work') && phase.pausedAt === undefined;
      if (running && phase.endsAt !== undefined) {
        const alert = dueAlert(phase.since, phase.endsAt, before, current);
        if (alert && settings.sound) beep(settings.soundMode ?? 'mix', alert === 'warning').catch(() => undefined);
        // Seen even when the phone stays silent.
        if (alert === 'end') onFlash();
        if (alert && settings.vibrate) navigator.vibrate?.(alert === 'end' ? [200, 100, 200] : 100);
        if (phase.kind === 'rest' && current >= phase.endsAt) tick();
      }
      before = current;
      setNow(current);
    };
    look();
    const timer = setInterval(look, 200);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, []);

  return now;
}

interface ActiveRunnerProps {
  data: RunnerData;
  state: RunnerState;
  ending: boolean;
}

function ActiveRunner({ data, state, ending }: ActiveRunnerProps) {
  const { session, settings } = data;
  const [drawer, setDrawer] = useState<'notes' | 'workout' | 'adjust'>();
  const [editing, setEditing] = useState<SetLog>();
  const { data: plan } = useLiveQuery(loadPlan);
  const [error, setError] = useState('');
  const lastTap = useRef(0);
  const wake = useWakeLock(true);

  const send = (action: RunnerAction) => {
    setError('');
    act(session.id, action).catch((e: unknown) => {
      setError(`Not saved: ${e instanceof Error ? e.message : String(e)}`);
    });
  };
  /** For the main buttons, which change the screen under the thumb. */
  const tap = (action: RunnerAction) => {
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) return;
    lastTap.current = now;
    if (settings.sound) unlockSound(settings.soundMode ?? 'mix').catch(() => undefined);
    send(action);
  };
  const [flashAt, setFlashAt] = useState(0);
  const now = useClock(data, state, () => send({ type: 'tick' }), () => setFlashAt(Date.now()));
  const flashing = now - flashAt < 1500;

  const discard = () => {
    if (!window.confirm('Discard this workout? It won’t count and Next up stays the same.')) return;
    discardSession(session.id).then(() => leaveForm({ name: 'home' }), (e: unknown) => setError(String(e)));
  };

  const step = findStep(state, state.current);
  const item = session.plannedItems.find((candidate) => candidate.id === step?.itemId);
  const exercise = data.exercises.find((candidate) => candidate.id === item?.exerciseId);
  const last = item ? lastSessionLogs(data.history[item.exerciseId] ?? [], item.id) : [];
  const pending = state.pending[0];
  const reminder = lastReminder(last);
  // During rest, the sets of the exercise just done.
  const lastDone = findStep(state, state.done.at(-1));
  const todayItemId = state.phase.kind === 'rest' ? lastDone?.itemId : item?.id;
  const today = todayItemId
    ? data.logs.filter((log) => log.itemId === todayItemId).sort((a, b) => a.setIndex - b.setIndex)
    : [];

  const drawers = (
    <>
      {editing && (
        <EditSet
          log={editing}
          name={data.exercises.find((candidate) => candidate.id === editing.exerciseId)?.name ?? 'Exercise'}
          data={data}
          state={state}
          onClose={() => setEditing(undefined)}
        />
      )}
      {drawer === 'adjust' && item && (
        <AdjustDrawer
          sessionId={session.id}
          item={item}
          setCount={state.steps.filter((other) => other.itemId === item.id).length}
          name={exercise?.name ?? 'Exercise'}
          workoutName={plan?.templates.find((template) => template.id === session.templateId)?.name}
          onClose={() => setDrawer(undefined)}
        />
      )}
      {drawer === 'notes' && (
        <NotesDrawer exercise={exercise} session={session} last={last} onClose={() => setDrawer(undefined)} />
      )}
      {drawer === 'workout' && (
        <WorkoutDrawer
          data={data}
          state={state}
          onAct={send}
          onEnd={() => {
            setDrawer(undefined);
            navigate({ name: 'workout-end' });
          }}
          onDiscard={discard}
          onClose={() => setDrawer(undefined)}
        />
      )}
    </>
  );

  const { phase } = state;
  const finished = phase.kind === 'finish' || !step || !item;
  if (ending || (finished && !pending)) {
    return (
      <>
        <FinishScreen
          data={data}
          state={state}
          onBack={finished && !pending ? undefined : () => navigate({ name: 'workout' })}
          onAct={send}
          onMenu={() => setDrawer('workout')}
          onDiscard={discard}
        />
        {drawers}
      </>
    );
  }

  const clock = pausedOr(phase, now);
  const paused = 'pausedAt' in phase && phase.pausedAt !== undefined;
  const left = 'endsAt' in phase && phase.endsAt !== undefined ? secondsLeft(phase.endsAt, clock) : undefined;
  const elapsed = formatClock((clock - phase.since) / 1000);
  const groupLabels = supersetLabels(session.plannedItems);
  const itemSets = state.steps.filter((other) => other.itemId === item?.id);
  const setLabel = step && item && (
    <>
      {item.warmup && 'Warm-up · '}
      {groupLabels[item.id] && `${groupLabels[item.id]} · `}
      Set {itemSets.indexOf(step) + 1} of {itemSets.length} · {formatTarget(item, state.tracking[item.exerciseId] ?? 'weight_reps')}</>
  );
  const startable = item !== undefined && state.timersEnabled && item.workSec !== undefined;
  const auto = item !== undefined && startsAutomatically(state, item);
  const setAutoStart = (itemId: string, on: boolean) => {
    setError('');
    rememberAutoStart(session.id, itemId, on).catch((e: unknown) => setError(`Not saved: ${String(e)}`));
  };
  const adjust = item && (
    <button
      type="button"
      onClick={() => setDrawer('adjust')}
      className="mx-auto flex min-h-12 items-center gap-2 rounded-xl px-3 text-slate-300 underline decoration-slate-600 underline-offset-4"
    >
      {formatTiming(item)} ✎
    </button>
  );
  const canSide2 = phase.kind === 'work' && phase.side === 1 && phase.endsAt !== undefined && item?.perSide;

  const main = () => {
    if (!step) return null;
    switch (phase.kind) {
      case 'ready':
        return { label: 'Start', run: () => tap({ type: 'start', key: step.key }) };
      case 'work':
        return canSide2
          ? { label: 'Start side 2', run: () => tap({ type: 'side2', key: step.key }) }
          : { label: 'Done', run: () => tap({ type: 'done', key: step.key }) };
      case 'rest':
        return { label: 'Skip rest', run: () => tap({ type: 'skipRest', key: step.key }) };
      case 'finish':
        return null;
    }
  };
  const primary = main();

  return (
    <>
      <Screen
        title={phase.kind === 'rest' ? 'Rest' : finished ? 'Last set' : (exercise?.name ?? 'Missing exercise')}
        back={homeBack}
        aside={
          <a href={formatRoute({ name: 'workout-end' })} className="-mr-2 inline-flex min-h-12 items-center px-2 text-emerald-400">
            End
          </a>
        }
        actions={
          <>
            {error && <ErrorNote>{error}</ErrorNote>}
            {canSide2 && step && (
              <button type="button" className={secondaryButton} onClick={() => tap({ type: 'done', key: step.key })}>
                Done with set
              </button>
            )}
            <div className="flex gap-3">
              {canPause(state) && (
                <button type="button" className={actionButton(false)} onClick={() => tap({ type: paused ? 'resume' : 'pause' })}>
                  {paused ? 'Resume' : 'Pause'}
                </button>
              )}
              {/* Start is optional unless time is the target. */}
              {phase.kind === 'ready' && item && startIsOptional(state, item) && step && !pending && (
                <button type="button" className={actionButton(false)} onClick={() => tap({ type: 'done', key: step.key })}>
                  Done
                </button>
              )}
              {primary && (
                <button type="button" className={actionButton(!pending)} onClick={primary.run}>{primary.label}</button>
              )}
              {pending && (
                <button type="button" className={actionButton(true)} onClick={() => tap({ type: 'saveLog', key: pending.key })}>
                  Save set
                </button>
              )}
            </div>
          </>
        }
      >
        {phase.kind === 'rest' ? (
          <>
            {left === undefined ? (
              <BigTime fallback={elapsed} />
            ) : (
              <div className="flex items-center justify-between gap-2">
                <button type="button" aria-label="15 seconds less" className={restButton} onClick={() => send({ type: 'adjustRest', bySec: -15 })}>−15</button>
                <BigTime left={left} fallback={elapsed} />
                <button type="button" aria-label="15 seconds more" className={restButton} onClick={() => send({ type: 'adjustRest', bySec: 15 })}>+15</button>
              </div>
            )}
            {item && startable && (
              <div role="group" aria-label="Next set timer" className="grid grid-cols-2 gap-2">
                {([false, true] as const).map((on) => (
                  <button
                    key={String(on)}
                    type="button"
                    aria-pressed={auto === on}
                    onClick={() => setAutoStart(item.id, on)}
                    className={`min-h-12 rounded-xl px-2 text-sm ${auto === on ? 'bg-emerald-500 font-semibold text-slate-950' : 'bg-slate-800'}`}
                  >
                    {on ? 'Start when rest ends' : 'Start myself'}
                  </button>
                ))}
              </div>
            )}
            <p className="text-center text-slate-300">
              Next: <span className="font-semibold text-slate-50">{exercise?.name ?? 'Missing exercise'}</span>
              <br />
              {setLabel}
            </p>
            {adjust}
          </>
        ) : (
          !finished && (
            <>
              <p className="text-lg text-slate-300">{setLabel}</p>
              {adjust}
              {last.length > 0 && (
                <p className="text-slate-400">
                  Last: {last.map((log) => formatSet(log)).join(', ')}
                  {reminder && <span className="font-semibold text-amber-300"> · {NEXT_TIME_LABELS[reminder]}</span>}
                </p>
              )}
              {phase.kind === 'ready' && phase.restEndedAt !== undefined && (
                <p className="text-slate-400">Rest ended {formatClock((now - phase.restEndedAt) / 1000)} ago</p>
              )}
              {phase.kind === 'ready' && item?.workSec !== undefined && (
                <p className="text-center text-7xl font-bold text-slate-500 tabular-nums">{formatClock(item.workSec)}</p>
              )}
              {phase.kind === 'work' && phase.endsAt !== undefined ? (
                <>
                  <BigTime left={left} fallback={elapsed} />
                  {item?.perSide && <p className="text-center text-slate-300">Side {phase.side} of 2</p>}
                </>
              ) : (
                phase.kind === 'work' && state.timersEnabled && <BigTime fallback={elapsed} />
              )}
            </>
          )
        )}
        {paused && <p role="status" className="text-center font-semibold text-amber-300">Paused</p>}
        {pending && (
          <PendingCard
            key={pending.key}
            pending={pending}
            data={data}
            state={state}
            onDraft={(values) => send({ type: 'draft', key: pending.key, values })}
            onUndo={() => tap({ type: 'undo', key: pending.key })}
            onDrop={() => tap({ type: 'dropLog', key: pending.key })}
          />
        )}
        {today.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {today.map((log) => (
              <button
                key={log.id}
                type="button"
                onClick={() => setEditing(log)}
                className="min-h-12 rounded-xl bg-slate-900 px-3 text-sm text-slate-300"
              >
                Set {log.setIndex + 1}: {formatSet(log)} ✎
              </button>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className={secondaryButton} onClick={() => setDrawer('notes')}>Notes</button>
          <button type="button" className={secondaryButton} onClick={() => setDrawer('workout')}>Workout</button>
        </div>
        {(wake === 'unsupported' || wake === 'failed') && (
          <p className="text-center text-sm text-amber-300">The screen may turn off during this workout.</p>
        )}
      </Screen>
      {drawers}
      {flashing && <div aria-hidden="true" className="time-flash pointer-events-none fixed inset-0 z-20" />}
    </>
  );
}

function BigTime({ left, fallback }: { left?: number; fallback: string }) {
  if (left === undefined) {
    return <p className="text-center text-3xl font-bold text-slate-400 tabular-nums">{fallback}</p>;
  }
  return (
    <p
      role="timer"
      className={`text-center text-7xl font-bold tabular-nums ${
        left <= 0 ? 'text-red-400' : left <= 10 ? 'text-amber-300' : 'text-emerald-400'
      }`}
    >
      {left < 0 ? `+${formatClock(-left)}` : formatClock(left)}
    </p>
  );
}

interface PendingCardProps {
  pending: PendingLog;
  data: RunnerData;
  state: RunnerState;
  onDraft: (values: LogValues) => void;
  onUndo: () => void;
  onDrop: () => void;
}

function PendingCard({ pending, data, state, onDraft, onUndo, onDrop }: PendingCardProps) {
  // Shown at once while typing; every change is also saved as a draft.
  const [values, setValues] = useState(pending.values);
  const step = findStep(state, pending.key);
  const item = data.session.plannedItems.find((candidate) => candidate.id === step?.itemId);
  const exercise = data.exercises.find((candidate) => candidate.id === item?.exerciseId);
  if (!step || !item) return null;
  const small = `${secondaryButton} !min-h-12 !text-base`;

  return (
    <section className="space-y-3 rounded-2xl bg-slate-900 p-4">
      <h2 className="break-words font-semibold">
        Log {exercise?.name ?? 'exercise'}, set {step.setIndex + 1}
        {state.pending.length > 1 && <span className="text-amber-300"> · {state.pending.length} unsaved</span>}
      </h2>
      <ValueFields
        tracking={state.tracking[item.exerciseId] ?? 'weight_reps'}
        settings={data.settings}
        values={values}
        askNextTime={state.steps.filter((other) => other.itemId === item.id).at(-1)?.key === pending.key}
        onChange={(next) => {
          setValues(next);
          onDraft(next);
        }}
      />
      <div className="grid grid-cols-2 gap-2">
        {state.done.at(-1) === pending.key ? (
          <button type="button" className={small} onClick={onUndo}>Undo Done</button>
        ) : <span />}
        <button type="button" className={small} onClick={onDrop}>Don’t log</button>
      </div>
    </section>
  );
}
