/**
 * Background service worker — message hub, vault cache, auto-lock, offscreen management.
 */

import type { Vault, PasswordEntry } from '@shared/types/index';
import {
  MSG,
  type ExtensionMessage,
  type MessageResponse,
} from '../shared/messages';
import {
  AUTO_LOCK_TIMEOUT,
  AUTO_LOCK_CHECK_INTERVAL,
  OFFSCREEN_DOCUMENT_PATH,
} from '../shared/constants';

// ── In-memory vault cache ───────────────────────────────────────────────────

let cachedVault: Vault | null = null;
let isUnlocked = false;
let lastActivity = Date.now();
let fheReady = false;

// ── Auto-lock timer ─────────────────────────────────────────────────────────

function resetActivity(): void {
  lastActivity = Date.now();
}

function checkAutoLock(): void {
  if (isUnlocked && Date.now() - lastActivity > AUTO_LOCK_TIMEOUT) {
    console.log('[FairPass SW] Auto-locking vault due to inactivity');
    lockVault();
  }
}

setInterval(checkAutoLock, AUTO_LOCK_CHECK_INTERVAL);

function lockVault(): void {
  cachedVault = null;
  isUnlocked = false;
  fheReady = false;
  // Tell offscreen to destroy FHE state
  void sendToOffscreen({ action: MSG.FHE_DESTROY });
}

// ── Offscreen document management ───────────────────────────────────────────

let creatingOffscreen: Promise<void> | null = null;

async function ensureOffscreenDocument(): Promise<void> {
  const existingContexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
    documentUrls: [chrome.runtime.getURL(OFFSCREEN_DOCUMENT_PATH)],
  });

  if (existingContexts.length > 0) {
    return;
  }

  if (creatingOffscreen) {
    await creatingOffscreen;
    return;
  }

  creatingOffscreen = chrome.offscreen.createDocument({
    url: OFFSCREEN_DOCUMENT_PATH,
    reasons: ['WORKERS'],
    justification: 'FHE encryption/decryption via Web Worker',
  });

  await creatingOffscreen;
  creatingOffscreen = null;
}

async function sendToOffscreen(message: ExtensionMessage): Promise<unknown> {
  await ensureOffscreenDocument();
  return chrome.runtime.sendMessage(message);
}

// ── Domain matching ─────────────────────────────────────────────────────────

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function matchPasswords(
  vault: Vault,
  query: string,
): PasswordEntry[] {
  const lowerQuery = query.toLowerCase();
  return Object.values(vault.passwords).filter(
    (entry) =>
      entry.domain.toLowerCase().includes(lowerQuery) ||
      entry.username.toLowerCase().includes(lowerQuery) ||
      entry.description.toLowerCase().includes(lowerQuery),
  );
}

function getPasswordsForDomain(
  vault: Vault,
  domain: string,
): PasswordEntry[] {
  const lowerDomain = domain.toLowerCase();
  return Object.values(vault.passwords).filter((entry) => {
    const entryDomain = entry.domain.toLowerCase();
    return (
      entryDomain === lowerDomain ||
      entryDomain.endsWith('.' + lowerDomain) ||
      lowerDomain.endsWith('.' + entryDomain)
    );
  });
}

// ── Message handler ─────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener(
  (
    message: ExtensionMessage,
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response: MessageResponse) => void,
  ): boolean => {
    resetActivity();

    switch (message.action) {
      case MSG.UNLOCK_VAULT: {
        void (async () => {
          try {
            let seed = message.seed;

            // Try the provided seed first
            await sendToOffscreen({ action: MSG.FHE_INIT, seed });
            fheReady = true;
            isUnlocked = true;

            // Load vault — may fail if passkey-derived seed differs from the
            // one used to encrypt the vault (extension RP origin ≠ web app origin).
            let loadResult = await sendToOffscreen({ action: MSG.LOAD_VAULT } as ExtensionMessage);
            let loadResponse = loadResult as MessageResponse | undefined;

            if (loadResponse && !loadResponse.success && loadResponse.error) {
              // Decrypt failed — try the cached "known good" seed from a
              // previous recovery-key unlock stored in chrome.storage.session.
              const stored = await chrome.storage.session.get('fairpass:seed');
              const cachedSeed = stored['fairpass:seed'] as number[] | undefined;
              if (cachedSeed && cachedSeed.length === 32) {
                console.log('[FairPass SW] Passkey seed failed, retrying with cached seed');
                // Re-init FHE with the cached seed
                await sendToOffscreen({ action: MSG.FHE_DESTROY });
                await sendToOffscreen({ action: MSG.FHE_INIT, seed: cachedSeed });
                loadResult = await sendToOffscreen({ action: MSG.LOAD_VAULT } as ExtensionMessage);
                loadResponse = loadResult as MessageResponse | undefined;
                seed = cachedSeed;
              }
            }

            if (loadResponse?.success) {
              cachedVault = loadResponse.data as Vault;
              // Cache the working seed so future biometric unlocks can use it
              await chrome.storage.session.set({ 'fairpass:seed': seed });
            }

            sendResponse({ success: true, data: cachedVault });
          } catch (err) {
            sendResponse({
              success: false,
              error: (err as Error).message,
            });
          }
        })();
        return true; // async response
      }

      case MSG.LOCK_VAULT: {
        lockVault();
        sendResponse({ success: true });
        return false;
      }

      case MSG.GET_VAULT: {
        sendResponse({
          success: true,
          data: cachedVault,
        });
        return false;
      }

      case MSG.LOAD_VAULT: {
        void (async () => {
          try {
            const result = await sendToOffscreen({ action: MSG.LOAD_VAULT } as ExtensionMessage);
            if (result && (result as MessageResponse).success) {
              cachedVault = (result as MessageResponse).data as Vault;
            }
            sendResponse({ success: true, data: cachedVault });
          } catch (err) {
            sendResponse({ success: false, error: (err as Error).message });
          }
        })();
        return true;
      }

      case MSG.SAVE_VAULT: {
        void (async () => {
          try {
            cachedVault = message.vault;
            const result = await sendToOffscreen(message);
            sendResponse(result as MessageResponse);
          } catch (err) {
            sendResponse({ success: false, error: (err as Error).message });
          }
        })();
        return true;
      }

      case MSG.GET_VAULT_STATUS: {
        sendResponse({
          success: true,
          data: {
            isUnlocked,
            fheReady,
            passwordCount: cachedVault
              ? Object.keys(cachedVault.passwords).length
              : 0,
          },
        });
        return false;
      }

      case MSG.SEARCH_PASSWORDS: {
        if (!cachedVault) {
          sendResponse({ success: false, error: 'Vault is locked' });
          return false;
        }
        const results = matchPasswords(cachedVault, message.query);
        sendResponse({ success: true, data: results });
        return false;
      }

      case MSG.GET_PASSWORDS_FOR_DOMAIN: {
        if (!cachedVault) {
          sendResponse({ success: false, error: 'Vault is locked' });
          return false;
        }
        const domainResults = getPasswordsForDomain(
          cachedVault,
          message.domain,
        );
        sendResponse({ success: true, data: domainResults });
        return false;
      }

      case MSG.AUTOFILL: {
        void (async () => {
          try {
            const [tab] = await chrome.tabs.query({
              active: true,
              currentWindow: true,
            });
            if (!tab?.id) {
              sendResponse({ success: false, error: 'No active tab' });
              return;
            }
            await chrome.tabs.sendMessage(tab.id, {
              action: MSG.AUTOFILL,
              username: message.username,
              password: message.password,
            });
            sendResponse({ success: true });
          } catch (err) {
            sendResponse({
              success: false,
              error: (err as Error).message,
            });
          }
        })();
        return true;
      }

      case MSG.GET_CURRENT_TAB_DOMAIN: {
        void (async () => {
          try {
            const [tab] = await chrome.tabs.query({
              active: true,
              currentWindow: true,
            });
            const domain = tab?.url ? extractDomain(tab.url) : '';
            sendResponse({ success: true, data: domain });
          } catch (err) {
            sendResponse({
              success: false,
              error: (err as Error).message,
            });
          }
        })();
        return true;
      }

      case MSG.FHE_PROGRESS: {
        // Forward progress to popup if needed
        sendResponse({ success: true });
        return false;
      }

      case MSG.FHE_READY: {
        fheReady = true;
        sendResponse({ success: true });
        return false;
      }

      case MSG.COPY_TO_CLIPBOARD: {
        void (async () => {
          try {
            const [tab] = await chrome.tabs.query({
              active: true,
              currentWindow: true,
            });
            if (tab?.id) {
              await chrome.scripting.executeScript({
                target: { tabId: tab.id },
                func: ((text: string) => {
                  void navigator.clipboard.writeText(text);
                }) as () => void,
                args: [message.text],
              });
            }
            sendResponse({ success: true });
          } catch (err) {
            sendResponse({
              success: false,
              error: (err as Error).message,
            });
          }
        })();
        return true;
      }

      case MSG.LOGIN_FORM_DETECTED: {
        // Content script detected a login form — could trigger badge update
        console.log(
          `[FairPass SW] Login form detected on ${message.domain}`,
        );
        sendResponse({ success: true });
        return false;
      }

      default: {
        sendResponse({ success: false, error: 'Unknown action' });
        return false;
      }
    }
  },
);

// ── Lifecycle ───────────────────────────────────────────────────────────────

chrome.runtime.onInstalled.addListener(() => {
  console.log('[FairPass SW] Extension installed');
});
