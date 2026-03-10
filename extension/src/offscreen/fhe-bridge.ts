/**
 * Offscreen FHE Bridge
 *
 * Creates and manages the FHE Web Worker inside an offscreen document.
 * Relays messages between the background service worker (via chrome.runtime)
 * and the FHE worker (via postMessage).
 *
 * Also handles LOAD_VAULT / SAVE_VAULT by reading Storacha creds and vault CID
 * from localStorage (shared origin with popup) and encrypting/decrypting via the worker.
 */

import { MSG, type ExtensionMessage, type MessageResponse } from '../shared/messages';
import { emptyVault } from '@shared/lib/vault-crud';
import * as storacha from '@shared/lib/storacha';
import type { Vault } from '@shared/types/index';

// ── FHE Worker ──────────────────────────────────────────────────────────────

let fheWorker: Worker | null = null;

// Map of pending FHE operation callbacks
const pendingOps = new Map<
  string,
  { resolve: (value: unknown) => void; reject: (err: Error) => void }
>();

let initResolve: ((value: unknown) => void) | null = null;
let initReject: ((err: Error) => void) | null = null;

function createFheWorker(): Worker {
  // The FHE worker is bundled from the main app's worker code
  const worker = new Worker(
    new URL('@shared/workers/fhe.worker.ts', import.meta.url),
    { type: 'module' },
  );

  worker.addEventListener('message', (event: MessageEvent) => {
    const msg = event.data;

    switch (msg.type) {
      case 'init-progress': {
        // Forward progress to service worker
        void chrome.runtime.sendMessage({
          action: MSG.FHE_PROGRESS,
          progress: msg.progress,
        });
        break;
      }

      case 'init-done': {
        // Notify service worker that FHE is ready
        void chrome.runtime.sendMessage({ action: MSG.FHE_READY });
        if (initResolve) {
          initResolve({ ready: true });
          initResolve = null;
          initReject = null;
        }
        break;
      }

      case 'encrypted': {
        const op = pendingOps.get(msg.id);
        if (op) {
          op.resolve(Array.from(msg.data as Uint8Array));
          pendingOps.delete(msg.id);
        }
        break;
      }

      case 'decrypted': {
        const op = pendingOps.get(msg.id);
        if (op) {
          op.resolve(msg.data);
          pendingOps.delete(msg.id);
        }
        break;
      }

      case 'exported-protected-key': {
        const op = pendingOps.get(msg.id);
        if (op) {
          op.resolve(Array.from(msg.data as Uint8Array));
          pendingOps.delete(msg.id);
        }
        break;
      }

      case 'imported-protected-key': {
        const op = pendingOps.get(msg.id);
        if (op) {
          op.resolve(true);
          pendingOps.delete(msg.id);
        }
        break;
      }

      case 'error': {
        if (msg.id) {
          const op = pendingOps.get(msg.id);
          if (op) {
            op.reject(new Error(msg.message));
            pendingOps.delete(msg.id);
          }
        } else if (initReject) {
          initReject(new Error(msg.message));
          initResolve = null;
          initReject = null;
        }
        break;
      }
    }
  });

  return worker;
}

function ensureWorker(): Worker {
  if (!fheWorker) {
    fheWorker = createFheWorker();
  }
  return fheWorker;
}

function destroyWorker(): void {
  if (fheWorker) {
    fheWorker.postMessage({ type: 'destroy' });
    fheWorker.terminate();
    fheWorker = null;
  }
  pendingOps.clear();
  initResolve = null;
  initReject = null;
}

// ── Encrypt / Decrypt helpers via FHE worker ────────────────────────────────

async function encryptViaWorker(plaintext: string): Promise<Uint8Array> {
  const worker = ensureWorker();
  const id = crypto.randomUUID();
  const promise = new Promise<number[]>((resolve, reject) => {
    pendingOps.set(id, { resolve: resolve as (v: unknown) => void, reject });
  });
  worker.postMessage({ type: 'encrypt', id, plaintext });
  const arr = await promise;
  return new Uint8Array(arr);
}

async function decryptViaWorker(ciphertext: Uint8Array): Promise<string> {
  const worker = ensureWorker();
  const id = crypto.randomUUID();
  const promise = new Promise<string>((resolve, reject) => {
    pendingOps.set(id, { resolve: resolve as (v: unknown) => void, reject });
  });
  worker.postMessage({ type: 'decrypt', id, ciphertext });
  return promise;
}

// ── LOAD_VAULT ──────────────────────────────────────────────────────────────

async function handleLoadVault(): Promise<Vault> {
  // If no CID locally but Storacha is configured, try to recover CID from space
  if (!storacha.getVaultCid() && storacha.isConfigured()) {
    try {
      await storacha.ensureClient();
    } catch {
      // Best-effort recovery
    }
  }

  const cid = storacha.getVaultCid();
  if (!cid) {
    console.info('[FHE Bridge] No vault CID found, returning empty vault');
    return emptyVault();
  }

  try {
    const encrypted = await storacha.downloadVault(cid);
    const json = await decryptViaWorker(encrypted);
    return JSON.parse(json) as Vault;
  } catch (err) {
    console.warn('[FHE Bridge] Failed to load vault from IPFS:', err);
    const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
    if (msg.includes('decrypt') || msg.includes('aes') || msg.includes('key')) {
      throw new Error(
        'Could not decrypt vault from Storacha. You may be logged in with a different passkey than the one used to encrypt the vault. Use your recovery key to restore access.',
      );
    }
    return emptyVault();
  }
}

// ── SAVE_VAULT ──────────────────────────────────────────────────────────────

async function handleSaveVault(vault: Vault): Promise<{ cid: string | null }> {
  const updated: Vault = {
    ...vault,
    version: vault.version + 1,
    updatedAt: Date.now(),
  };

  const json = JSON.stringify(updated);
  const encrypted = await encryptViaWorker(json);

  let cid: string | null = null;

  if (storacha.isConfigured()) {
    try {
      const ok = await storacha.ensureClient();
      if (ok) {
        cid = await storacha.uploadVault(encrypted);
      }
    } catch (err) {
      console.error('[FHE Bridge] Storacha upload failed', err);
    }
  } else {
    console.info('[FHE Bridge] Storacha not configured, skipping upload');
  }

  return { cid };
}

// ── Chrome runtime message handler ──────────────────────────────────────────

chrome.runtime.onMessage.addListener(
  (
    message: ExtensionMessage,
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response: MessageResponse) => void,
  ): boolean => {
    switch (message.action) {
      case MSG.FHE_INIT: {
        const worker = ensureWorker();
        const seed = new Uint8Array(message.seed);
        worker.postMessage({ type: 'init', seed });

        const promise = new Promise((resolve, reject) => {
          initResolve = resolve;
          initReject = reject;
        });

        void promise
          .then((data) => sendResponse({ success: true, data }))
          .catch((err) =>
            sendResponse({ success: false, error: (err as Error).message }),
          );

        return true; // async response
      }

      case MSG.FHE_ENCRYPT: {
        const worker = ensureWorker();
        const promise = new Promise((resolve, reject) => {
          pendingOps.set(message.id, { resolve, reject });
        });

        worker.postMessage({
          type: 'encrypt',
          id: message.id,
          plaintext: message.plaintext,
        });

        void promise
          .then((data) => sendResponse({ success: true, data }))
          .catch((err) =>
            sendResponse({ success: false, error: (err as Error).message }),
          );

        return true;
      }

      case MSG.FHE_DECRYPT: {
        const worker = ensureWorker();
        const ciphertext = new Uint8Array(message.ciphertext);
        const promise = new Promise((resolve, reject) => {
          pendingOps.set(message.id, { resolve, reject });
        });

        worker.postMessage({
          type: 'decrypt',
          id: message.id,
          ciphertext,
        });

        void promise
          .then((data) => sendResponse({ success: true, data }))
          .catch((err) =>
            sendResponse({ success: false, error: (err as Error).message }),
          );

        return true;
      }

      case MSG.FHE_DESTROY: {
        destroyWorker();
        sendResponse({ success: true });
        return false;
      }

      case MSG.LOAD_VAULT: {
        void handleLoadVault()
          .then((vault) => sendResponse({ success: true, data: vault }))
          .catch((err) =>
            sendResponse({ success: false, error: (err as Error).message }),
          );
        return true;
      }

      case MSG.SAVE_VAULT: {
        void handleSaveVault(message.vault)
          .then((result) => sendResponse({ success: true, data: result }))
          .catch((err) =>
            sendResponse({ success: false, error: (err as Error).message }),
          );
        return true;
      }

      default:
        // Not for us — ignore
        return false;
    }
  },
);

console.log('[FairPass Offscreen] FHE bridge loaded');
