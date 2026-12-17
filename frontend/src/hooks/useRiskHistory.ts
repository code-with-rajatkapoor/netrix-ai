import { useCallback, useEffect, useState } from 'react';
import { networkApi } from '../api/client';
import type { RiskSnapshotPoint } from '../types';

/**
 * Loads genuine historical risk snapshots stored by the backend.
 * No values are generated or synthesised on the client.
 */
export function useRiskHistory(networkId: string, refreshKey?: number) {
  const [snapshots, setSnapshots] = useState<RiskSnapshotPoint[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setError(null);
      const response = await networkApi.getHistory(networkId);
      setSnapshots(response.data.snapshots || []);
    } catch (err) {
      console.error('Failed to load risk history:', err);
      setError('Could not load historical snapshots');
      setSnapshots([]);
    } finally {
      setIsLoading(false);
    }
  }, [networkId]);

  useEffect(() => {
    setIsLoading(true);
    reload();
  }, [reload, refreshKey]);

  return { snapshots, isLoading, error, reload };
}
