/**
 * useStoracha — React hook for Storacha connection state.
 *
 * Tracks whether the Storacha client is configured and handles connection.
 */

import { useState, useCallback } from 'react';
import * as storacha from '../lib/storacha.ts';

// ── Types ─────────────────────────────────────────────────────────────────────

interface StorachaState {
  configured: boolean;
  connecting: boolean;
  error: string | null;
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useStoracha() {
  const [state, setState] = useState<StorachaState>({
    configured: storacha.isConfigured(),
    connecting: false,
    error: null,
  });

  /**
   * Initialize the Storacha client with user-provided credentials and persist them.
   */
  const connect = useCallback(
    async (key: string, proof: string, spaceDID: string): Promise<void> => {
      setState((s) => ({ ...s, connecting: true, error: null }));
      try {
        await storacha.initStoracha(key, proof);
        storacha.saveCredentials(key, proof, spaceDID);
        setState({ configured: true, connecting: false, error: null });
      } catch (err) {
        setState({
          configured: false,
          connecting: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    },
    [],
  );

  /**
   * Returns true when Storacha credentials are stored in localStorage.
   */
  const isConfigured = useCallback((): boolean => {
    return storacha.isConfigured();
  }, []);

  return {
    configured: state.configured,
    connecting: state.connecting,
    error: state.error,
    connect,
    isConfigured,
  };
}
