import { useState, useEffect, useCallback } from 'react';
import * as webauthn from '@shared/lib/webauthn';
import { recoverFromMnemonic } from '@shared/lib/recovery';

interface PopupLoginProps {
  onUnlock: (seed: Uint8Array) => Promise<void>;
  fheProgress: number;
  error?: string | null;
}

const LS_CREDENTIAL_ID = 'fairpass:credentialId';

export default function PopupLogin({ onUnlock, fheProgress, error: externalError }: PopupLoginProps) {
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasCredential, setHasCredential] = useState(false);
  const [username, setUsername] = useState('');
  const [showRecovery, setShowRecovery] = useState(false);
  const [recoveryWords, setRecoveryWords] = useState('');
  const [recovering, setRecovering] = useState(false);
  const isInitializing = fheProgress > 0 && fheProgress < 100;

  useEffect(() => {
    setHasCredential(localStorage.getItem(LS_CREDENTIAL_ID) !== null);
  }, []);

  const handleRegister = useCallback(async () => {
    if (!username.trim()) {
      setError('Please enter a username');
      return;
    }
    setError(null);
    setIsAuthenticating(true);
    try {
      const { seed } = await webauthn.register(username.trim());
      await onUnlock(seed);
    } catch (err) {
      setError((err as Error).message || 'Registration failed');
    } finally {
      setIsAuthenticating(false);
    }
  }, [username, onUnlock]);

  const handleLogin = useCallback(async () => {
    setError(null);
    setIsAuthenticating(true);
    try {
      const { seed } = await webauthn.login();
      await onUnlock(seed);
    } catch (err) {
      setError((err as Error).message || 'Authentication failed');
    } finally {
      setIsAuthenticating(false);
    }
  }, [onUnlock]);

  const handleRecover = useCallback(async () => {
    const words = recoveryWords
      .trim()
      .split(/[\s,]+/)
      .filter((w) => w.length > 0);

    if (words.length !== 24) {
      setError('Please enter all 24 words from your recovery key.');
      return;
    }

    setRecovering(true);
    setError(null);

    try {
      const seed = recoverFromMnemonic(words);
      localStorage.setItem(LS_CREDENTIAL_ID, 'recovered');
      localStorage.setItem('fairpass:derivationMethod', 'recovery');
      await onUnlock(seed);
    } catch (err) {
      setError((err as Error).message || 'Recovery failed');
      setRecovering(false);
    }
  }, [recoveryWords, onUnlock]);

  const displayError = error || externalError;

  return (
    <div className="w-full h-full bg-gray-950 flex flex-col items-center justify-center p-6">
      {/* Logo */}
      <div className="mb-6 text-center">
        <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-gradient-to-br from-indigo-500 to-indigo-700 flex items-center justify-center">
          <svg
            className="w-7 h-7 text-white"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d={showRecovery
                ? "M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z"
                : "M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
              }
            />
          </svg>
        </div>
        <h1 className="text-lg font-bold text-white">
          {showRecovery ? 'Recovery Key' : 'FairPass'}
        </h1>
        <p className="text-xs text-gray-400 mt-1">
          {showRecovery
            ? 'Enter your 24-word recovery key'
            : 'Decentralized password manager'}
        </p>
      </div>

      {/* Progress bar (during FHE init) */}
      {isInitializing && (
        <div className="w-full mb-4">
          <div className="flex justify-between text-xs text-gray-400 mb-1">
            <span>{recovering ? 'Restoring vault...' : 'Initializing encryption...'}</span>
            <span>{fheProgress}%</span>
          </div>
          <div className="w-full h-2 bg-gray-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-500 rounded-full transition-all duration-300"
              style={{ width: `${fheProgress}%` }}
            />
          </div>
        </div>
      )}

      {showRecovery ? (
        /* Recovery flow */
        <div className="w-full space-y-3">
          <textarea
            value={recoveryWords}
            onChange={(e) => { setRecoveryWords(e.target.value); setError(null); }}
            placeholder="Enter your 24 recovery words separated by spaces..."
            rows={4}
            disabled={recovering || isInitializing}
            className="w-full px-4 py-3 bg-gray-900 border border-gray-800 rounded-xl text-white text-sm font-mono placeholder-gray-500 focus:outline-none focus:border-indigo-500 transition-colors resize-none disabled:opacity-50"
          />
          <button
            onClick={() => void handleRecover()}
            disabled={recovering || isInitializing || !recoveryWords.trim()}
            className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-500 disabled:bg-gray-700 disabled:text-gray-500 text-white font-medium rounded-xl transition-colors flex items-center justify-center gap-2"
          >
            {recovering || isInitializing ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Restoring...
              </>
            ) : (
              'Restore Vault'
            )}
          </button>
          <button
            onClick={() => { setShowRecovery(false); setError(null); }}
            className="w-full text-xs text-gray-400 hover:text-gray-300 transition-colors py-1"
          >
            Back to passkey login
          </button>
        </div>
      ) : hasCredential ? (
        /* Login flow */
        <div className="w-full space-y-3">
          <button
            onClick={handleLogin}
            disabled={isAuthenticating || isInitializing}
            className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-500 disabled:bg-gray-700 disabled:text-gray-500 text-white font-medium rounded-xl transition-colors flex items-center justify-center gap-2"
          >
            {isAuthenticating ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Authenticating...
              </>
            ) : isInitializing ? (
              'Initializing...'
            ) : (
              'Unlock with Passkey'
            )}
          </button>
          <button
            onClick={() => setShowRecovery(true)}
            className="w-full text-xs text-gray-500 hover:text-gray-400 transition-colors py-1"
          >
            Use Recovery Key
          </button>
        </div>
      ) : (
        /* Registration flow */
        <div className="w-full space-y-3">
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Enter username"
            className="w-full px-4 py-3 bg-gray-900 border border-gray-800 rounded-xl text-white text-sm placeholder-gray-500 focus:outline-none focus:border-indigo-500 transition-colors"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleRegister();
            }}
          />
          <button
            onClick={handleRegister}
            disabled={isAuthenticating || isInitializing}
            className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-500 disabled:bg-gray-700 disabled:text-gray-500 text-white font-medium rounded-xl transition-colors flex items-center justify-center gap-2"
          >
            {isAuthenticating ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Creating Passkey...
              </>
            ) : isInitializing ? (
              'Initializing...'
            ) : (
              'Create Passkey & Setup'
            )}
          </button>
          <button
            onClick={() => setShowRecovery(true)}
            className="w-full text-xs text-gray-500 hover:text-gray-400 transition-colors py-1"
          >
            Use Recovery Key
          </button>
        </div>
      )}

      {/* Error */}
      {displayError && (
        <div className="mt-4 p-3 bg-red-900/30 border border-red-800 rounded-lg text-red-300 text-xs text-center w-full">
          {displayError}
        </div>
      )}
    </div>
  );
}
