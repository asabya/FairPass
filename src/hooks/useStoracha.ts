/**
 * useStoracha — React hook for Storacha connection state.
 *
 * Tracks whether the Storacha client is configured and handles connection.
 */

import { useState, useCallback, useEffect } from 'react';
import * as storacha from '../lib/storacha.ts';

// ── Types ─────────────────────────────────────────────────────────────────────

interface StorachaState {
  configured: boolean;
  connected: boolean;
  connecting: boolean;
  error: string | null;
  lastSyncTime: number | null;
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useStoracha() {
  const [state, setState] = useState<StorachaState>({
    configured: storacha.isConfigured(),
    connected: false,
    connecting: false,
    error: null,
    lastSyncTime: storacha.getLastSyncTime(),
  });

  // Whenever configured becomes true, try to initialise the client.
  useEffect(() => {
    if (!state.configured) return;
    let cancelled = false;
    setState((s) => ({ ...s, connecting: true, error: null }));
    void storacha.ensureClient().then((ok) => {
      if (!cancelled) {
        setState((s) => ({
          ...s,
          connected: ok,
          connecting: false,
          error: ok ? null : 'Failed to connect to Storacha. Check credentials in Settings.',
          lastSyncTime: storacha.getLastSyncTime(),
        }));
      }
    });
    return () => { cancelled = true; };
  }, [state.configured]);

  /**
   * Initialize the Storacha client with user-provided credentials and persist them.
   */
  const connect = useCallback(
    async (key: string, proof: string, spaceDID: string): Promise<void> => {
      setState((s) => ({ ...s, connecting: true, error: null }));
      try {
        await storacha.initStoracha(key, proof);
        storacha.saveCredentials(key, proof, spaceDID);
        if (!storacha.getVaultCid()) {
          // No CID in localStorage — recover from space
          await storacha.recoverVaultCid();
        }
        setState({
          configured: true,
          connected: true,
          connecting: false,
          error: null,
          lastSyncTime: storacha.getLastSyncTime(),
        });
      } catch (err) {
        setState({
          configured: false,
          connected: false,
          connecting: false,
          error: err instanceof Error ? err.message : String(err),
          lastSyncTime: null,
        });
      }
    },
    [],
  );

  /**
   * Disconnect from Storacha: clear credentials and reset client.
   */
  const disconnect = useCallback(() => {
    storacha.clearCredentials();
    storacha.resetClient();
    setState({
      configured: false,
      connected: false,
      connecting: false,
      error: null,
      lastSyncTime: null,
    });
  }, []);

  /**
   * Returns true when Storacha credentials are stored in localStorage.
   */
  const isConfigured = useCallback((): boolean => {
    return storacha.isConfigured();
  }, []);

  return {
    configured: state.configured,
    connected: state.connected,
    connecting: state.connecting,
    error: state.error,
    lastSyncTime: state.lastSyncTime,
    connect,
    disconnect,
    isConfigured,
  };
}
