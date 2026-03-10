import { useState, useEffect } from 'react';
import { useAuth } from './hooks/useAuth';
import { useVault } from './hooks/useVault';
import Setup from './components/Setup';
import Login from './components/Login';
import VaultView from './components/VaultView';

export default function App() {
  const auth = useAuth();
  const vaultHook = useVault();
  const [setupDone, setSetupDone] = useState(() => auth.isSetupComplete());

  // Load vault when authenticated
  useEffect(() => {
    if (auth.status === 'authenticated' && !vaultHook.vault && !vaultHook.loading) {
      void vaultHook.load();
    }
  }, [auth.status, vaultHook.vault, vaultHook.loading, vaultHook.load]);

  // Auto-lock: clear vault on tab close
  useEffect(() => {
    const handleUnload = () => {
      auth.logout();
    };
    window.addEventListener('beforeunload', handleUnload);
    return () => window.removeEventListener('beforeunload', handleUnload);
  }, [auth.logout]);

  if (!setupDone) {
    return <Setup onComplete={() => setSetupDone(true)} />;
  }

  if (auth.status !== 'authenticated') {
    return <Login auth={auth} />;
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
      addPassword={vaultHook.addPassword}
      updatePassword={vaultHook.updatePassword}
      deletePassword={vaultHook.deletePassword}
      addNote={vaultHook.addNote}
      updateNote={vaultHook.updateNote}
      deleteNote={vaultHook.deleteNote}
    />
  );
}
