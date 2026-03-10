import { useState, useEffect, useCallback } from 'react';
import { AlertCircle, Key, LogOut } from 'lucide-react';
import { useAuth } from './hooks/useAuth';
import { useVault } from './hooks/useVault';
import { useStoracha } from './hooks/useStoracha';
import Setup from './components/Setup';
import Login from './components/Login';
import VaultView from './components/VaultView';

export default function App() {
  const auth = useAuth();
  const vaultHook = useVault();
  const {
    configured: storachaConfigured,
    connected: storachaConnected,
    connecting: storachaConnecting,
    error: storachaError,
    lastSyncTime,
    connect: storachaConnect,
    disconnect: storachaDisconnect,
  } = useStoracha();
  const [setupDone, setSetupDone] = useState(() => auth.isSetupComplete());

  const syncNow = useCallback(() => {
    void vaultHook.load();
  }, [vaultHook.load]);

  // Load vault when authenticated (skip if already errored to avoid retry loops)
  useEffect(() => {
    if (auth.status === 'authenticated' && !vaultHook.vault && !vaultHook.loading && !vaultHook.error) {
      void vaultHook.load();
    }
  }, [auth.status, vaultHook.vault, vaultHook.loading, vaultHook.error, vaultHook.load]);

  // When Storacha connects, sync vault bidirectionally:
  // - If local vault has data but Storacha is empty → push to Storacha
  // - If local vault is empty but Storacha has data → pull from Storacha
  // Skip if there's already an error (e.g. decryption failure) to avoid retry loops.
  useEffect(() => {
    if (!storachaConnected || auth.status !== 'authenticated' || !vaultHook.vault || vaultHook.error) return;

    const localHasData = Object.keys(vaultHook.vault.passwords).length > 0;
    const localIsEmpty = vaultHook.vault.version === 0 && !localHasData;

    if (localIsEmpty) {
      // Pull from Storacha (CID was recovered by ensureClient/recoverVaultCid)
      void vaultHook.load();
    } else if (localHasData) {
      // Push local vault to Storacha (covers: passwords added before Storacha config)
      void vaultHook.pushToStoracha();
    }
  }, [storachaConnected, auth.status, vaultHook.vault, vaultHook.error, vaultHook.load, vaultHook.pushToStoracha]);

  // Auto-lock: clear vault on tab close
  useEffect(() => {
    const handleUnload = () => {
      auth.logout();
    };
    window.addEventListener('beforeunload', handleUnload);
    return () => window.removeEventListener('beforeunload', handleUnload);
  }, [auth.logout]);

  if (!setupDone) {
    return (
      <Setup
        onComplete={() => setSetupDone(true)}
        onLoginExisting={() => setSetupDone(true)}
      />
    );
  }

  if (auth.status !== 'authenticated') {
    return <Login auth={auth} />;
  }

  // Vault decryption error — alert user and stop (no retry)
  if (vaultHook.error) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-gray-900 rounded-2xl p-8 shadow-xl border border-gray-800 space-y-6">
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="p-4 bg-red-600/20 rounded-2xl">
              <AlertCircle className="w-10 h-10 text-red-400" />
            </div>
            <h1 className="text-xl font-bold text-gray-100">Vault Decryption Failed</h1>
            <p className="text-gray-400 text-sm">{vaultHook.error}</p>
          </div>
          <div className="space-y-3">
            <button
              onClick={() => { auth.logout(); }}
              className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-medium px-6 py-3 rounded-xl transition-colors"
            >
              <Key className="w-4 h-4" />
              Sign In with Recovery Key
            </button>
            <button
              onClick={() => { auth.logout(); }}
              className="w-full flex items-center justify-center gap-2 text-sm text-gray-400 hover:text-gray-300 transition-colors py-2"
            >
              <LogOut className="w-4 h-4" />
              Log Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Loading vault
  if (vaultHook.loading || !vaultHook.vault) {
    return (
      <div className="min-h-screen bg-gray-950 text-white flex items-center justify-center">
        <div className="text-gray-400">Loading vault...</div>
      </div>
    );
  }

  return (
    <VaultView
      vault={vaultHook.vault}
      onLogout={auth.logout}
      syncing={vaultHook.syncing}
      storachaConfigured={storachaConfigured}
      storachaConnected={storachaConnected}
      storachaConnecting={storachaConnecting}
      storachaError={storachaError}
      lastSyncTime={lastSyncTime}
      onStorachaConnect={storachaConnect}
      onStorachaDisconnect={storachaDisconnect}
      onSyncNow={syncNow}
      addPassword={vaultHook.addPassword}
      updatePassword={vaultHook.updatePassword}
      deletePassword={vaultHook.deletePassword}
      addNote={vaultHook.addNote}
      updateNote={vaultHook.updateNote}
      deleteNote={vaultHook.deleteNote}
    />
  );
}
