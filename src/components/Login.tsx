/**
 * Login — WebAuthn authentication screen with FHE init progress.
 */

import { Lock, Loader2, AlertCircle } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

type AuthHook = ReturnType<typeof useAuth>;

interface LoginProps {
  auth: AuthHook;
}

export default function Login({ auth }: LoginProps) {
  const isLoggingIn = auth.status === 'logging-in';
  const isError = auth.status === 'error';

  // Derive human-readable stage label
  let stageLabel = '';
  if (isLoggingIn) {
    if (auth.fheProgress === 0) {
      stageLabel = 'Verifying identity…';
    } else {
      stageLabel = `Preparing your vault… ${auth.fheProgress}%`;
    }
  }

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-gray-900 rounded-2xl p-8 shadow-xl border border-gray-800 space-y-8">
        {/* Icon + heading */}
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="p-4 bg-indigo-600/20 rounded-2xl">
            <Lock className="w-10 h-10 text-indigo-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-100">Unlock Your Vault</h1>
            <p className="text-gray-400 mt-2">
              Use your device biometric or security key to sign in.
            </p>
          </div>
        </div>

        {/* Progress section */}
        {isLoggingIn && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-400">{stageLabel}</span>
              {auth.fheProgress > 0 && (
                <span className="text-indigo-400 font-medium">{auth.fheProgress}%</span>
              )}
            </div>
            <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-600 to-indigo-400 rounded-full transition-all duration-300"
                style={{ width: `${auth.fheProgress > 0 ? auth.fheProgress : 5}%` }}
              />
            </div>
          </div>
        )}

        {/* Error */}
        {isError && auth.error && (
          <div className="flex items-start gap-2 text-red-400 text-sm bg-red-400/10 rounded-xl px-4 py-3">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{auth.error}</span>
          </div>
        )}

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
            className="text-sm text-gray-500 hover:text-gray-400 transition-colors"
            onClick={() => {
              // Placeholder — recovery flow not yet implemented
              alert('Recovery key restore coming soon.');
            }}
          >
            Use Recovery Key
          </button>
        </div>
      </div>
    </div>
  );
}
