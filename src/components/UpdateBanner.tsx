import { useRegisterSW } from 'virtual:pwa-register/react';

/** Offers a new version instead of reloading by itself, which could interrupt a workout. */
export function UpdateBanner() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <button
      type="button"
      onClick={() => void updateServiceWorker(true)}
      className="min-h-14 w-full rounded-2xl bg-emerald-500 px-6 text-lg font-semibold text-slate-950 active:bg-emerald-400"
    >
      Update available — tap to reload
    </button>
  );
}
