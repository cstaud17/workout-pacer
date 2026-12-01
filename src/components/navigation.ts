import { useEffect, useState } from 'react';
import { formatRoute, parseRoute, type Route } from '../core/route';

let unsaved = false;
let currentHash = window.location.hash;

/** While true, leaving the screen (including the back gesture) asks first. */
export function useUnsavedGuard(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    unsaved = true;
    window.addEventListener('beforeunload', warn);
    return () => {
      unsaved = false;
      window.removeEventListener('beforeunload', warn);
    };
  }, [active]);
}

export function navigate(route: Route): void {
  window.location.hash = formatRoute(route);
}

/** After a save: moves on without asking, and Back won't return to the form. */
export function leaveForm(route: Route): void {
  unsaved = false;
  window.location.replace(formatRoute(route));
}

export function useRoute(): Route {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onHashChange = () => {
      const next = window.location.hash;
      if (next === currentHash) return;
      if (unsaved && !window.confirm('Discard your unsaved changes?')) {
        // pushState does not fire hashchange, so the form stays mounted.
        window.history.pushState(null, '', currentHash || '#/');
        return;
      }
      unsaved = false;
      currentHash = next;
      setHash(next);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  return parseRoute(hash);
}
