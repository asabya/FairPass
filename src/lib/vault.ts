/**
 * Vault CRUD operations with IndexedDB caching and Storacha sync.
 *
 * loadVault() — fast path from IDB, background sync from Storacha
 * saveVault() — encrypt → IDB → fire-and-forget upload to Storacha
 * Mutation helpers follow an immutable pattern, returning new Vault objects.
 */

import { openDB } from 'idb';
import type { IDBPDatabase } from 'idb';
import type { Vault } from '../types/index.ts';
import * as fhe from './fhe.ts';
import * as storacha from './storacha.ts';
import { emptyVault } from './vault-crud.ts';

// Re-export all pure CRUD functions so existing imports continue to work.
export {
  emptyVault,
  addPassword,
  updatePassword,
  deletePassword,
  searchPasswords,
  addNote,
  updateNote,
  deleteNote,
  searchNotes,
  importCSV,
  exportCSV,
  exportJSON,
  parseCSVLine,
} from './vault-crud.ts';

// ── Constants ─────────────────────────────────────────────────────────────────

const DB_NAME = 'fairpass';
const STORE_NAME = 'vault';
const IDB_KEY = 'encrypted';

// ── IndexedDB helpers ────────────────────────────────────────────────────────

async function getDB(): Promise<IDBPDatabase> {
  return openDB(DB_NAME, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    },
  });
}

// ── Load / Save ───────────────────────────────────────────────────────────────

/**
 * Load vault: try IndexedDB first (fast), then try Storacha for newer data.
 */
export async function loadVault(): Promise<Vault> {
  const db = await getDB();
  const encrypted = await db.get(STORE_NAME, IDB_KEY) as Uint8Array | undefined;

  let vault: Vault;

  if (encrypted) {
    try {
      const json = await fhe.decrypt(encrypted);
      vault = JSON.parse(json) as Vault;
    } catch (err) {
      console.error('[vault] Failed to decrypt IDB vault, starting empty', err);
      vault = emptyVault();
    }
  } else {
    vault = emptyVault();
  }

  // Try to fetch from Storacha and return the newer vault if available.
  // ensureClient() also recovers vault CID from space if missing locally.
  try {
    if (storacha.isConfigured()) {
      await storacha.ensureClient();
    }
    const cid = storacha.getVaultCid();
    if (cid) {
      const remoteEncrypted = await storacha.downloadVault(cid);
      const remoteJson = await fhe.decrypt(remoteEncrypted);
      const remoteVault = JSON.parse(remoteJson) as Vault;

      if (remoteVault.version > vault.version) {
        const db2 = await getDB();
        await db2.put(STORE_NAME, remoteEncrypted, IDB_KEY);
        console.info('[vault] Updated from Storacha (newer version found)');
        vault = remoteVault;
      }
    }
  } catch (err) {
    console.warn('[vault] Storacha sync failed:', err);
    // If decryption failed, the current passkey doesn't match the one used
    // to encrypt the vault. Surface this as an error so the UI can alert the
    // user instead of silently returning an empty vault and retrying.
    const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
    if (msg.includes('decrypt') || msg.includes('aes') || msg.includes('key')) {
      throw new Error(
        'Could not decrypt vault from Storacha. You may be logged in with a different passkey than the one used to encrypt the vault. Use your recovery key to restore access.',
      );
    }
  }

  return vault;
}

/**
 * Push the current IDB-cached vault to Storacha without modifying it.
 * Used after first Storacha config to back up passwords saved before config.
 */
export async function pushToStoracha(): Promise<void> {
  const db = await getDB();
  const encrypted = await db.get(STORE_NAME, IDB_KEY) as Uint8Array | undefined;
  if (!encrypted) return;

  if (!storacha.isConfigured()) return;
  const ok = await storacha.ensureClient();
  if (!ok) return;

  await storacha.uploadVault(encrypted);
  console.info('[vault] Pushed existing vault to Storacha');
}

/**
 * Save vault: increment version → serialize → encrypt → IDB → Storacha (async).
 */
export async function saveVault(vault: Vault): Promise<void> {
  const updated: Vault = {
    ...vault,
    version: vault.version + 1,
    updatedAt: Date.now(),
  };

  const json = JSON.stringify(updated);
  const encrypted = await fhe.encrypt(json);

  const db = await getDB();
  await db.put(STORE_NAME, encrypted, IDB_KEY);

  // Fire-and-forget Storacha upload (only if credentials exist and client can init).
  if (storacha.isConfigured()) {
    void storacha.ensureClient().then((ok) => {
      if (ok) void storacha.uploadVault(encrypted).catch((err) => {
        console.error('[vault] Storacha upload failed', err);
      });
    });
  }
}
