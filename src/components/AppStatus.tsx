import { useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { formatOfflineStatus, type OfflineState } from '../core/offlineStatus';

/** Resolves once the worker is active and the app's page is really in its cache. */
async function checkOffline(registration: ServiceWorkerRegistration): Promise<OfflineState> {
  const installing = registration.installing;
  const installFailed = new Promise<OfflineState>((resolve) => {
    installing?.addEventListener('statechange', () => {
      if (installing.state === 'redundant' && !registration.active) {
        resolve({ kind: 'failed', reason: 'install did not finish' });
      }
    });
  });
  const cached = navigator.serviceWorker.ready.then(async (): Promise<OfflineState> => {
    const page = await caches.match(`${import.meta.env.BASE_URL}index.html`, { ignoreSearch: true });
    return page ? { kind: 'ready' } : { kind: 'failed', reason: 'page is not in the cache' };
  });
  return Promise.race([installFailed, cached]);
}

const toFailure = (error: unknown): OfflineState => ({ kind: 'failed', reason: String(error) });

const isStandalone = window.matchMedia('(display-mode: standalone)').matches;

/** Offline status, plus a button for new versions: reloading by itself could interrupt a workout. */
export function AppStatus({ workoutOpen }: { workoutOpen: boolean }) {
  const [offline, setOffline] = useState<OfflineState>(
    'serviceWorker' in navigator ? { kind: 'checking' } : { kind: 'unsupported' },
  );
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (registration) checkOffline(registration).catch(toFailure).then(setOffline);
    },
    onRegisterError: (error: unknown) => setOffline(toFailure(error)),
  });

  return (
    <div className="space-y-3">
      <p className="text-center text-sm text-slate-400" role="status">
        {formatOfflineStatus(offline, isStandalone)}
      </p>
      {needRefresh && !workoutOpen && (
        <button
          type="button"
          onClick={() => void updateServiceWorker(true)}
          className="min-h-14 w-full rounded-2xl bg-emerald-500 px-6 text-lg font-semibold text-slate-950 active:bg-emerald-400"
        >
          Update available — tap to reload
        </button>
      )}
    </div>
  );
}
