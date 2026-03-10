import { useState, useEffect, useCallback } from 'react';
import type { Vault, PasswordEntry } from '@shared/types/index';
import { MSG } from '../../shared/messages';
import PasswordCard from './PasswordCard';
import StorachaSettings from '@shared/components/StorachaSettings';
import * as storacha from '@shared/lib/storacha';

interface PopupSearchProps {
  vault: Vault | null;
  onLock: () => void;
  onVaultReload?: () => void;
}

export default function PopupSearch({ vault, onLock, onVaultReload }: PopupSearchProps) {
  const [search, setSearch] = useState('');
  const [currentDomain, setCurrentDomain] = useState('');
  const [filteredPasswords, setFilteredPasswords] = useState<PasswordEntry[]>(
    [],
  );
  const [showSettings, setShowSettings] = useState(false);
  const [storachaConfigured, setStorachaConfigured] = useState(storacha.isConfigured());
  const [storachaConnected, setStorachaConnected] = useState(false);
  const [storachaConnecting, setStorachaConnecting] = useState(false);
  const [storachaError, setStorachaError] = useState<string | null>(null);

  // Get current tab domain on mount
  useEffect(() => {
    void (async () => {
      try {
        const response = await chrome.runtime.sendMessage({
          action: MSG.GET_CURRENT_TAB_DOMAIN,
        });
        if (response?.success && response.data) {
          setCurrentDomain(response.data as string);
        }
      } catch {
        // Ignore - no active tab
      }
    })();
  }, []);

  // Filter passwords based on search or current domain
  useEffect(() => {
    if (!vault) {
      setFilteredPasswords([]);
      return;
    }

    const allPasswords = Object.values(vault.passwords);
    const query = search.trim().toLowerCase();

    if (query) {
      setFilteredPasswords(
        allPasswords.filter(
          (entry) =>
            entry.domain.toLowerCase().includes(query) ||
            entry.username.toLowerCase().includes(query) ||
            entry.description.toLowerCase().includes(query),
        ),
      );
    } else if (currentDomain) {
      // Auto-match current tab domain
      const domainMatches = allPasswords.filter((entry) => {
        const entryDomain = entry.domain.toLowerCase();
        const tabDomain = currentDomain.toLowerCase();
        return (
          entryDomain === tabDomain ||
          entryDomain.endsWith('.' + tabDomain) ||
          tabDomain.endsWith('.' + entryDomain)
        );
      });
      // Show domain matches first, then the rest
      const rest = allPasswords.filter((e) => !domainMatches.includes(e));
      setFilteredPasswords([...domainMatches, ...rest]);
    } else {
      setFilteredPasswords(allPasswords);
    }
  }, [vault, search, currentDomain]);

  const handleAutofill = useCallback(
    async (entry: PasswordEntry) => {
      await chrome.runtime.sendMessage({
        action: MSG.AUTOFILL,
        username: entry.username,
        password: entry.password,
      });
      // Close popup after autofill
      window.close();
    },
    [],
  );

  const handleCopy = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback: route through service worker → content script
      await chrome.runtime.sendMessage({
        action: MSG.COPY_TO_CLIPBOARD,
        text,
      });
    }
  }, []);

  const handleStorachaConnect = useCallback(async (key: string, proof: string, spaceDID: string) => {
    setStorachaConnecting(true);
    setStorachaError(null);
    try {
      storacha.saveCredentials(key, proof, spaceDID);
      // Auto-discover vault CID from space uploads
      await storacha.ensureClient();
      setStorachaConfigured(true);
      setStorachaConnected(true);
      // Reload vault from Storacha now that creds + CID are recovered
      if (onVaultReload) onVaultReload();
    } catch (err) {
      setStorachaError((err as Error).message);
    } finally {
      setStorachaConnecting(false);
    }
  }, [onVaultReload]);

  const handleStorachaDisconnect = useCallback(() => {
    storacha.clearCredentials();
    storacha.resetClient();
    setStorachaConfigured(false);
    setStorachaConnected(false);
  }, []);

  const handleStorachaSyncNow = useCallback(() => {
    if (onVaultReload) onVaultReload();
  }, [onVaultReload]);

  return (
    <div className="w-full h-full bg-gray-950 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-indigo-700 flex items-center justify-center">
            <svg
              className="w-4 h-4 text-white"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
              />
            </svg>
          </div>
          <span className="text-white font-semibold text-sm">FairPass</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setShowSettings(true)}
            className="text-gray-400 hover:text-white p-1 rounded hover:bg-gray-800 transition-colors"
            title="Storage settings"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </button>
          <button
            onClick={onLock}
            className="text-gray-400 hover:text-white text-xs px-2 py-1 rounded hover:bg-gray-800 transition-colors"
            title="Lock vault"
          >
            Lock
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="px-4 py-3">
        <div className="relative">
          <svg
            className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              currentDomain
                ? `Search or showing ${currentDomain}...`
                : 'Search passwords...'
            }
            className="w-full pl-9 pr-4 py-2 bg-gray-900 border border-gray-800 rounded-lg text-white text-sm placeholder-gray-500 focus:outline-none focus:border-indigo-500 transition-colors"
            autoFocus
          />
        </div>
      </div>

      {/* Password list */}
      <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-2">
        {filteredPasswords.length === 0 ? (
          <div className="text-center text-gray-500 text-sm mt-8">
            {vault && Object.keys(vault.passwords).length === 0
              ? 'No passwords saved yet'
              : 'No matching passwords'}
          </div>
        ) : (
          filteredPasswords.map((entry) => (
            <PasswordCard
              key={entry.id}
              entry={entry}
              isCurrentDomain={
                currentDomain !== '' &&
                entry.domain.toLowerCase().includes(currentDomain.toLowerCase())
              }
              onAutofill={() => void handleAutofill(entry)}
              onCopyUsername={() => void handleCopy(entry.username)}
              onCopyPassword={() => void handleCopy(entry.password)}
            />
          ))
        )}
      </div>

      {showSettings && (
        <StorachaSettings
          configured={storachaConfigured}
          connected={storachaConnected}
          connecting={storachaConnecting}
          error={storachaError}
          lastSyncTime={storacha.getLastSyncTime()}
          onConnect={handleStorachaConnect}
          onDisconnect={handleStorachaDisconnect}
          onSyncNow={handleStorachaSyncNow}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
