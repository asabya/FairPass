/**
 * Login — WebAuthn authentication screen with FHE init progress.
 * Includes recovery key restore flow for when passkey is unavailable.
 */

import { useState } from 'react';
import { Lock, Loader2, AlertCircle, Key } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { recoverFromMnemonic } from '../lib/recovery';
import * as fhe from '../lib/fhe';

type AuthHook = ReturnType<typeof useAuth>;

interface LoginProps {
  auth: AuthHook;
}

export default function Login({ auth }: LoginProps) {
  const isLoggingIn = auth.status === 'logging-in';
  const isError = auth.status === 'error';

  const [showRecovery, setShowRecovery] = useState(false);
  const [recoveryWords, setRecoveryWords] = useState('');
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [recoveryProgress, setRecoveryProgress] = useState(0);

  // Derive human-readable stage label
  let stageLabel = '';
  const progress = recovering ? recoveryProgress : auth.fheProgress;
  if (isLoggingIn || recovering) {
    if (progress === 0) {
      stageLabel = recovering ? 'Restoring from recovery key…' : 'Verifying identity…';
    } else {
      stageLabel = `Preparing your vault… ${progress}%`;
    }
  }

  const handleRecover = async () => {
    const words = recoveryWords
      .trim()
      .split(/[\s,]+/)
      .filter((w) => w.length > 0);

    if (words.length !== 24) {
      setRecoveryError('Please enter all 24 words from your recovery key.');
      return;
    }

    setRecovering(true);
    setRecoveryError(null);
    setRecoveryProgress(0);

    try {
      const seed = recoverFromMnemonic(words);
      await fhe.initFHE(seed, (p) => setRecoveryProgress(p));
      // Re-persist credential info so future logins work
      localStorage.setItem('fairpass:credentialId', 'recovered');
      localStorage.setItem('fairpass:derivationMethod', 'recovery');
      // Trigger the auth state change by calling the auth hook's internal state
      // We need to set auth to authenticated — use a workaround via login-like flow
      auth.recoverWithSeed(seed);
    } catch (err) {
      setRecoveryError(err instanceof Error ? err.message : String(err));
      setRecovering(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-gray-900 rounded-2xl p-8 shadow-xl border border-gray-800 space-y-8">
        {/* Icon + heading */}
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="p-4 bg-indigo-600/20 rounded-2xl">
            {showRecovery ? (
              <Key className="w-10 h-10 text-indigo-400" />
            ) : (
              <Lock className="w-10 h-10 text-indigo-400" />
            )}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-100">
              {showRecovery ? 'Restore with Recovery Key' : 'Unlock Your Vault'}
            </h1>
            <p className="text-gray-400 mt-2">
              {showRecovery
                ? 'Enter the 24 words from your recovery key to restore access.'
                : 'Use your device biometric or security key to sign in.'}
            </p>
          </div>
        </div>

        {/* Progress section */}
        {(isLoggingIn || recovering) && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-400">{stageLabel}</span>
              {progress > 0 && (
                <span className="text-indigo-400 font-medium">{progress}%</span>
              )}
            </div>
            <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-600 to-indigo-400 rounded-full transition-all duration-300"
                style={{ width: `${progress > 0 ? progress : 5}%` }}
              />
            </div>
          </div>
        )}

        {/* Error */}
        {((isError && auth.error) || recoveryError) && (
          <div className="flex items-start gap-2 text-red-400 text-sm bg-red-400/10 rounded-xl px-4 py-3">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{recoveryError || auth.error}</span>
          </div>
        )}

        {/* Recovery key input */}
        {showRecovery ? (
          <div className="space-y-4">
            <textarea
              value={recoveryWords}
              onChange={(e) => { setRecoveryWords(e.target.value); setRecoveryError(null); }}
              placeholder="Enter your 24 recovery words separated by spaces..."
              rows={4}
              disabled={recovering}
              className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono text-sm resize-none disabled:opacity-50"
            />
            <button
              onClick={() => void handleRecover()}
              disabled={recovering || !recoveryWords.trim()}
              className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium px-6 py-3 rounded-xl transition-colors"
            >
              {recovering ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Restoring…
                </>
              ) : (
                'Restore Vault'
              )}
            </button>
            <button
              onClick={() => { setShowRecovery(false); setRecoveryError(null); }}
              className="w-full text-sm text-gray-400 hover:text-gray-300 transition-colors py-2"
            >
              Back to biometric login
            </button>
          </div>
        ) : (
          <>
            {/* Primary action */}
            <div className="space-y-3">
              <button
                onClick={() => auth.login()}
                disabled={isLoggingIn}
                className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium px-6 py-3 rounded-xl transition-colors"
              >
                {isLoggingIn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {auth.fheProgress === 0 ? 'Verifying…' : 'Preparing Vault…'}
                  </>
                ) : (
                  'Use Biometric'
                )}
              </button>

              {isError && (
                <button
                  onClick={() => auth.login()}
                  className="w-full text-sm text-indigo-400 hover:text-indigo-300 transition-colors py-2"
                >
                  Try Again
                </button>
              )}
            </div>

            {/* Recovery key link */}
            <div className="text-center">
              <button
                onClick={() => setShowRecovery(true)}
                className="text-sm text-gray-500 hover:text-gray-400 transition-colors"
              >
                Use Recovery Key
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
