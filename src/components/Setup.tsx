/**
 * Setup — 3-screen wizard for first-time configuration.
 *
 * Screen 1: Biometric registration (WebAuthn)
 * Screen 2: Storacha storage connection
 * Screen 3: Recovery key display & verification
 */

import { useState, useEffect } from 'react';
import { Shield, Loader2, AlertCircle } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useStoracha } from '../hooks/useStoracha';
import RecoveryKey from './RecoveryKey';

interface SetupProps {
  onComplete: () => void;
  onLoginExisting?: () => void;
}

type Screen = 'biometric' | 'storacha' | 'recovery';

export default function Setup({ onComplete, onLoginExisting }: SetupProps) {
  const auth = useAuth();
  const storachaHook = useStoracha();

  const [screen, setScreen] = useState<Screen>('biometric');
  const [seed, setSeed] = useState<Uint8Array | null>(null);
  const [username, setUsername] = useState('');
  const [showUsernameInput, setShowUsernameInput] = useState(false);

  // Storacha form state
  const [key, setKey] = useState('');
  const [proof, setProof] = useState('');
  const [spaceDID, setSpaceDID] = useState('');

  // Recovery verification state
  const [recoveryVerified, setRecoveryVerified] = useState(false);

  // ── Effects: advance screens on state changes ──────────────────────────────

  // When registration completes, capture seed and move to storacha screen
  useEffect(() => {
    if (screen === 'biometric' && auth.status === 'authenticated' && auth.seed) {
      setSeed(auth.seed);
      setScreen('storacha');
    }
  }, [screen, auth.status, auth.seed]);

  // When storacha connects, move to recovery screen
  useEffect(() => {
    if (screen === 'storacha' && storachaHook.configured) {
      setScreen('recovery');
    }
  }, [screen, storachaHook.configured]);

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleBiometricClick = async () => {
    if (!showUsernameInput) {
      setShowUsernameInput(true);
      return;
    }
    if (!username.trim()) return;
    await auth.register(username.trim());
  };

  const handleStorachaConnect = async () => {
    await storachaHook.connect(key, proof, spaceDID);
  };

  // ── Step indicator ─────────────────────────────────────────────────────────

  const stepLabels: Record<Screen, string> = {
    biometric: 'Step 1 of 3',
    storacha: 'Step 2 of 3',
    recovery: 'Step 3 of 3',
  };

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-gray-900 rounded-2xl p-8 shadow-xl border border-gray-800">
        {/* Step indicator */}
        <p className="text-xs text-gray-500 text-right mb-6">{stepLabels[screen]}</p>

        {/* ── Screen 1: Biometric ─────────────────────────────────────────── */}
        {screen === 'biometric' && (
          <div className="space-y-6">
            <div className="flex flex-col items-center gap-4 text-center">
              <div className="p-4 bg-indigo-600/20 rounded-2xl">
                <Shield className="w-10 h-10 text-indigo-400" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-gray-100">Secure Your Vault</h2>
                <p className="text-gray-400 mt-2 max-w-sm">
                  FairPass uses your device's biometric or security key to protect your
                  vault. No passwords, no servers — just you.
                </p>
              </div>
            </div>

            {showUsernameInput && (
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleBiometricClick();
                }}
                placeholder="Choose a display name"
                autoFocus
                className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            )}

            {auth.error && (
              <div className="flex items-center gap-2 text-red-400 text-sm bg-red-400/10 rounded-xl px-4 py-3">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {auth.error}
              </div>
            )}

            <button
              onClick={handleBiometricClick}
              disabled={
                auth.status === 'registering' ||
                (showUsernameInput && !username.trim())
              }
              className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium px-6 py-3 rounded-xl transition-colors"
            >
              {auth.status === 'registering' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Registering…
                </>
              ) : (
                'Set Up Biometric'
              )}
            </button>

            {onLoginExisting && (
              <button
                onClick={onLoginExisting}
                className="w-full text-center text-sm text-gray-400 hover:text-indigo-400 transition-colors"
              >
                Already have a passkey? Sign in
              </button>
            )}
          </div>
        )}

        {/* ── Screen 2: Storacha ──────────────────────────────────────────── */}
        {screen === 'storacha' && (
          <div className="space-y-6">
            <div className="text-center space-y-2">
              <h2 className="text-2xl font-bold text-gray-100">Connect Storage</h2>
              <p className="text-gray-400 max-w-sm mx-auto">
                Connect your Storacha account to store your encrypted vault on
                decentralized storage.
              </p>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm text-gray-400">Key</label>
                <textarea
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  placeholder="Paste your Storacha key here…"
                  rows={4}
                  className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono text-sm resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm text-gray-400">Proof</label>
                <textarea
                  value={proof}
                  onChange={(e) => setProof(e.target.value)}
                  placeholder="Paste your delegation proof here…"
                  rows={4}
                  className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono text-sm resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm text-gray-400">Space DID</label>
                <input
                  type="text"
                  value={spaceDID}
                  onChange={(e) => setSpaceDID(e.target.value)}
                  placeholder="did:key:…"
                  className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono text-sm"
                />
              </div>
            </div>

            {storachaHook.error && (
              <div className="flex items-center gap-2 text-red-400 text-sm bg-red-400/10 rounded-xl px-4 py-3">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {storachaHook.error}
              </div>
            )}

            <button
              onClick={handleStorachaConnect}
              disabled={
                storachaHook.connecting ||
                !key.trim() ||
                !proof.trim() ||
                !spaceDID.trim()
              }
              className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium px-6 py-3 rounded-xl transition-colors"
            >
              {storachaHook.connecting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Connecting…
                </>
              ) : (
                'Connect'
              )}
            </button>
          </div>
        )}

        {/* ── Screen 3: Recovery Key ──────────────────────────────────────── */}
        {screen === 'recovery' && seed && (
          <div className="space-y-6">
            <RecoveryKey seed={seed} onVerified={() => setRecoveryVerified(true)} />

            {recoveryVerified && (
              <button
                onClick={onComplete}
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium px-6 py-3 rounded-xl transition-colors"
              >
                Continue to Vault
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
