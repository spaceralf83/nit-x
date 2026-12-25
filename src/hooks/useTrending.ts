import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchAggregatedTrends,
  type AggregatedTrend,
  type TrendInstanceError,
} from '../api/trends';

interface TrendingState {
  trends: AggregatedTrend[];
  errors: TrendInstanceError[];
  loading: boolean;
  fetchedAt: number | null;
}

const EMPTY_STATE: TrendingState = {
  trends: [],
  errors: [],
  loading: false,
  fetchedAt: null,
};

export function useTrending(instanceUrls: string[], enabled: boolean) {
  const instanceKey = instanceUrls.join('|');
  const [state, setState] = useState<TrendingState>(EMPTY_STATE);
  const abortRef = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    abortRef.current?.abort();
    const instances = instanceKey ? instanceKey.split('|') : [];
    if (!enabled || instances.length === 0) {
      setState(EMPTY_STATE);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setState((previous) => ({ ...previous, loading: true, errors: [] }));

    try {
      const result = await fetchAggregatedTrends(instances, controller.signal);
      if (controller.signal.aborted) return;
      setState({ ...result, loading: false });
    } catch (error) {
      if (controller.signal.aborted) return;
      setState((previous) => ({
        ...previous,
        loading: false,
        errors: [
          {
            instanceUrl: '',
            message:
              error instanceof Error
                ? error.message
                : 'Trends konnten nicht geladen werden.',
          },
        ],
      }));
    }
  }, [enabled, instanceKey]);

  useEffect(() => {
    void refresh();
    return () => abortRef.current?.abort();
  }, [refresh]);

  return { ...state, refresh };
}
