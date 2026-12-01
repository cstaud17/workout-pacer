import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';

export interface LiveResult<T> {
  /** undefined while loading. */
  data?: T;
  error?: string;
}

/** Re-runs when the data changes. `query` must be a stable function, not an inline one. */
export function useLiveQuery<T>(query: () => Promise<T>): LiveResult<T> {
  const [result, setResult] = useState<LiveResult<T>>({});
  useEffect(() => {
    const subscription = liveQuery(query).subscribe({
      next: (data) => setResult({ data }),
      error: (error: unknown) => setResult({ error: String(error) }),
    });
    return () => subscription.unsubscribe();
  }, [query]);
  return result;
}
