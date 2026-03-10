/**
 * useAuth — authentication state and operations.
 *
 * Manages the full auth lifecycle: registration via WebAuthn → FHE init →
 * authenticated, and the reverse for logout.
 */

import { useState, useCallback } from 'react';
import * as webauthn from '../lib/webauthn.ts';
import * as fhe from '../lib/fhe.ts';

// ── Types ─────────────────────────────────────────────────────────────────────

type AuthStatus =
  | 'initial'
  | 'registering'
  | 'logging-in'
  | 'authenticated'
  | 'error';

interface AuthState {
  status: AuthStatus;
  seed: Uint8Array | null;
  fheProgress: number;
  error: string | null;
}

const LS_CREDENTIAL_ID = 'fairpass:credentialId';
const LS_STORACHA_CREDENTIALS = 'fairpass:storacha:credentials';

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useAuth() {
  const [state, setState] = useState<AuthState>({
    status: 'initial',
    seed: null,
    fheProgress: 0,
    error: null,
  });

  const register = useCallback(async (username: string): Promise<void> => {
    setState((s) => ({ ...s, status: 'registering', error: null, fheProgress: 0 }));
    try {
      const { seed } = await webauthn.register(username);
      await fhe.initFHE(seed, (progress) => {
        setState((s) => ({ ...s, fheProgress: progress }));
      });
      setState({
        status: 'authenticated',
        seed,
        fheProgress: 100,
        error: null,
      });
    } catch (err) {
      setState({
        status: 'error',
        seed: null,
        fheProgress: 0,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }, []);

  const login = useCallback(async (): Promise<void> => {
    setState((s) => ({ ...s, status: 'logging-in', error: null, fheProgress: 0 }));
    try {
      const { seed } = await webauthn.login();
      await fhe.initFHE(seed, (progress) => {
        setState((s) => ({ ...s, fheProgress: progress }));
      });
      setState({
        status: 'authenticated',
        seed,
        fheProgress: 100,
        error: null,
      });
    } catch (err) {
      setState({
        status: 'error',
        seed: null,
        fheProgress: 0,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }, []);

  const logout = useCallback((): void => {
    fhe.destroy();
    setState({
      status: 'initial',
      seed: null,
      fheProgress: 0,
      error: null,
    });
  }, []);

  /**
   * Returns true when both a WebAuthn credential and Storacha config are present
   * in localStorage, indicating the user has completed setup.
   */
  const isSetupComplete = useCallback((): boolean => {
    return (
      localStorage.getItem(LS_CREDENTIAL_ID) !== null &&
      localStorage.getItem(LS_STORACHA_CREDENTIALS) !== null
    );
  }, []);

  return {
    status: state.status,
    seed: state.seed,
    fheProgress: state.fheProgress,
    error: state.error,
    register,
    login,
    logout,
    isSetupComplete,
  };
}
