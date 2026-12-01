import { useEffect, useState } from 'react';

export type WakeLockStatus = 'off' | 'on' | 'released' | 'unsupported' | 'failed';

/** Keeps the screen on while `active`. The phone drops the lock when hidden, so it is taken again. */
export function useWakeLock(active: boolean): WakeLockStatus {
  const [status, setStatus] = useState<WakeLockStatus>('off');

  useEffect(() => {
    if (!active) {
      setStatus('off');
      return;
    }
    if (!('wakeLock' in navigator)) {
      setStatus('unsupported');
      return;
    }
    let cancelled = false;
    let requesting = false;
    let lock: WakeLockSentinel | undefined;

    const acquire = async () => {
      if (cancelled || requesting || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      requesting = true;
      try {
        const taken = await navigator.wakeLock.request('screen');
        if (cancelled) {
          await taken.release();
          return;
        }
        lock = taken;
        setStatus('on');
        taken.addEventListener('release', () => {
          if (!cancelled) setStatus('released');
        });
      } catch {
        if (!cancelled) setStatus('failed');
      } finally {
        requesting = false;
      }
    };

    void acquire();
    const onVisible = () => void acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release().catch(() => undefined);
    };
  }, [active]);

  return status;
}
