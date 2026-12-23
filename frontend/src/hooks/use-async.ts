"use client";

import { useCallback, useEffect, useState } from "react";

export interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

interface Stored<T> {
  key: string;
  data: T | null;
  error: string | null;
}

/** Minimal data-fetching hook for admin screens (deps trigger refetch). */
export function useAsync<T>(fetcher: () => Promise<T>, deps: unknown[] = []): AsyncState<T> {
  const [tick, setTick] = useState(0);
  const [stored, setStored] = useState<Stored<T>>({ key: "", data: null, error: null });
  const key = `${JSON.stringify(deps)}#${tick}`;

  const reload = useCallback(() => setTick((value) => value + 1), []);

  useEffect(() => {
    let cancelled = false;
    fetcher()
      .then((result) => {
        if (!cancelled) setStored({ key, data: result, error: null });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setStored({
            key,
            data: null,
            error: err instanceof Error ? err.message : "Something went wrong.",
          });
        }
      });
    return () => {
      cancelled = true;
    };
    // Fetcher identity changes every render; deps + tick define refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const fresh = stored.key === key;
  return {
    // Stale data stays visible during a refetch; loading is for first load.
    data: stored.data,
    loading: !fresh && stored.data === null && stored.error === null,
    error: fresh ? stored.error : null,
    reload,
  };
}
