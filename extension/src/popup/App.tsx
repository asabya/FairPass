import { useState, useEffect, useCallback } from 'react';
import type { Vault } from '@shared/types/index';
import { MSG } from '../shared/messages';
import PopupLogin from './components/PopupLogin';
import PopupSearch from './components/PopupSearch';

type VaultStatus = {
  isUnlocked: boolean;
  fheReady: boolean;
  passwordCount: number;
};

export default function App() {
  const [vault, setVault] = useState<Vault | null>(null);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [fheProgress, setFheProgress] = useState(0);
  const [vaultError, setVaultError] = useState<string | null>(null);

  const checkVaultStatus = useCallback(async () => {
    try {
      const response = await chrome.runtime.sendMessage({ action: MSG.GET_VAULT_STATUS });
      setIsLoading(false);
      if (response?.success) {
        const status = response.data as VaultStatus;
        setIsUnlocked(status.isUnlocked);
        if (status.isUnlocked) {
          const vaultResponse = await chrome.runtime.sendMessage({ action: MSG.GET_VAULT });
          if (vaultResponse?.success && vaultResponse.data) {
            setVault(vaultResponse.data as Vault);
          }
        }
      }
    } catch {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkVaultStatus();

    // Listen for FHE progress updates
    const listener = (
      message: { action: string; progress?: number },
      _sender: chrome.runtime.MessageSender,
      _sendResponse: (response?: unknown) => void,
    ): boolean | undefined => {
      if (message.action === MSG.FHE_PROGRESS && message.progress != null) {
        setFheProgress(message.progress);
      }
      if (message.action === MSG.FHE_READY) {
        void checkVaultStatus();
      }
      return undefined;
    };

    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, [checkVaultStatus]);

  const handleUnlock = useCallback(async (seed: Uint8Array) => {
    setFheProgress(0);
    setVaultError(null);
    const response = await chrome.runtime.sendMessage({
      action: MSG.UNLOCK_VAULT,
      seed: Array.from(seed),
    });
    if (response?.success) {
      setIsUnlocked(true);
      if (response.data) {
        setVault(response.data as Vault);
      }
    } else if (response?.error) {
      // Vault load failed (e.g. decryption error with wrong passkey)
      setVaultError(response.error as string);
      // Lock so user can retry with recovery key
      await chrome.runtime.sendMessage({ action: MSG.LOCK_VAULT });
      setIsUnlocked(false);
    }
  }, []);

  const handleLock = useCallback(async () => {
    await chrome.runtime.sendMessage({ action: MSG.LOCK_VAULT });
    setVault(null);
    setIsUnlocked(false);
    setFheProgress(0);
    setVaultError(null);
  }, []);

  const handleVaultReload = useCallback(async () => {
    try {
      const response = await chrome.runtime.sendMessage({ action: MSG.LOAD_VAULT });
      if (response?.success && response.data) {
        setVault(response.data as Vault);
      } else if (response?.error) {
        setVaultError(response.error as string);
      }
    } catch (err) {
      console.error('[Popup] Failed to reload vault', err);
    }
  }, []);

  if (isLoading) {
    return (
      <div className="w-full h-full bg-gray-950 flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isUnlocked) {
    return <PopupLogin onUnlock={handleUnlock} fheProgress={fheProgress} error={vaultError} />;
  }

  return <PopupSearch vault={vault} onLock={handleLock} onVaultReload={() => void handleVaultReload()} />;
}
