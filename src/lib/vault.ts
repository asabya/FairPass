/**
 * Vault CRUD operations with IndexedDB caching and Storacha sync.
 *
 * loadVault() — fast path from IDB, background sync from Storacha
 * saveVault() — encrypt → IDB → fire-and-forget upload to Storacha
 * Mutation helpers follow an immutable pattern, returning new Vault objects.
 */

import { openDB } from 'idb';
import type { IDBPDatabase } from 'idb';
import type { Vault, PasswordEntry, NoteEntry } from '../types/index.ts';
import * as fhe from './fhe.ts';
import * as storacha from './storacha.ts';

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

function emptyVault(): Vault {
  return {
    version: 0,
    passwords: {},
    notes: {},
    updatedAt: Date.now(),
  };
}

// ── Load / Save ───────────────────────────────────────────────────────────────

/**
 * Load vault: try IndexedDB first (fast), then sync from Storacha in background.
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

  // Background: fetch from Storacha, compare versions, update if newer.
  void (async () => {
    try {
      const cid = storacha.getVaultCid();
      if (!cid) return;

      const remoteEncrypted = await storacha.downloadVault(cid);
      const remoteJson = await fhe.decrypt(remoteEncrypted);
      const remoteVault = JSON.parse(remoteJson) as Vault;

      if (remoteVault.version > vault.version) {
        const db2 = await getDB();
        await db2.put(STORE_NAME, remoteEncrypted, IDB_KEY);
        console.info('[vault] Updated IDB from Storacha (newer version found)');
      }
    } catch (err) {
      console.warn('[vault] Background Storacha sync failed', err);
    }
  })();

  return vault;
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

  // Fire-and-forget Storacha upload.
  void storacha.uploadVault(encrypted).catch((err) => {
    console.error('[vault] Storacha upload failed', err);
  });
}

// ── Password CRUD ─────────────────────────────────────────────────────────────

export function addPassword(
  vault: Vault,
  entry: Omit<PasswordEntry, 'id' | 'createdAt' | 'updatedAt'>,
): Vault {
  const id = crypto.randomUUID();
  const now = Date.now();
  const newEntry: PasswordEntry = {
    ...entry,
    id,
    createdAt: now,
    updatedAt: now,
  };
  return {
    ...vault,
    passwords: { ...vault.passwords, [id]: newEntry },
    updatedAt: now,
  };
}

export function updatePassword(
  vault: Vault,
  id: string,
  updates: Partial<PasswordEntry>,
): Vault {
  const existing = vault.passwords[id];
  if (!existing) return vault;
  const now = Date.now();
  const updated: PasswordEntry = { ...existing, ...updates, id, updatedAt: now };
  return {
    ...vault,
    passwords: { ...vault.passwords, [id]: updated },
    updatedAt: now,
  };
}

export function deletePassword(vault: Vault, id: string): Vault {
  const { [id]: _removed, ...rest } = vault.passwords;
  return {
    ...vault,
    passwords: rest,
    updatedAt: Date.now(),
  };
}

export function searchPasswords(vault: Vault, query: string): PasswordEntry[] {
  const q = query.toLowerCase();
  return Object.values(vault.passwords).filter((entry) => {
    return (
      entry.domain.toLowerCase().includes(q) ||
      entry.username.toLowerCase().includes(q) ||
      entry.description.toLowerCase().includes(q)
    );
  });
}

// ── Note CRUD ─────────────────────────────────────────────────────────────────

export function addNote(
  vault: Vault,
  entry: Omit<NoteEntry, 'id' | 'createdAt' | 'updatedAt'>,
): Vault {
  const id = crypto.randomUUID();
  const now = Date.now();
  const newEntry: NoteEntry = {
    ...entry,
    id,
    createdAt: now,
    updatedAt: now,
  };
  return {
    ...vault,
    notes: { ...vault.notes, [id]: newEntry },
    updatedAt: now,
  };
}

export function updateNote(
  vault: Vault,
  id: string,
  updates: Partial<NoteEntry>,
): Vault {
  const existing = vault.notes[id];
  if (!existing) return vault;
  const now = Date.now();
  const updated: NoteEntry = { ...existing, ...updates, id, updatedAt: now };
  return {
    ...vault,
    notes: { ...vault.notes, [id]: updated },
    updatedAt: now,
  };
}

export function deleteNote(vault: Vault, id: string): Vault {
  const { [id]: _removed, ...rest } = vault.notes;
  return {
    ...vault,
    notes: rest,
    updatedAt: Date.now(),
  };
}

export function searchNotes(vault: Vault, query: string): NoteEntry[] {
  const q = query.toLowerCase();
  return Object.values(vault.notes).filter((entry) => {
    return (
      entry.title.toLowerCase().includes(q) ||
      entry.message.toLowerCase().includes(q)
    );
  });
}

// ── Import / Export ───────────────────────────────────────────────────────────

/**
 * Import passwords from a CSV string.
 * Expected columns (header row): description, url/domain, login/username, password
 * Also handles: name, site, url, login, user
 */
export function importCSV(vault: Vault, csvContent: string): Vault {
  const lines = csvContent.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return vault;

  const headers = lines[0]!.split(',').map((h) => h.trim().toLowerCase().replace(/"/g, ''));

  const colIndex = (candidates: string[]): number => {
    for (const c of candidates) {
      const i = headers.indexOf(c);
      if (i !== -1) return i;
    }
    return -1;
  };

  const descCol = colIndex(['description', 'name', 'title']);
  const domainCol = colIndex(['url', 'domain', 'site', 'website']);
  const userCol = colIndex(['login', 'username', 'user', 'email']);
  const passCol = colIndex(['password', 'pass', 'secret']);

  let result = vault;

  for (let i = 1; i < lines.length; i++) {
    const raw = lines[i]!;
    // Simple CSV parse — handles quoted fields with commas.
    const cols = parseCSVLine(raw);

    const description = descCol >= 0 ? (cols[descCol] ?? '') : '';
    const domain = domainCol >= 0 ? (cols[domainCol] ?? '') : '';
    const username = userCol >= 0 ? (cols[userCol] ?? '') : '';
    const password = passCol >= 0 ? (cols[passCol] ?? '') : '';

    if (!username && !domain && !password) continue;

    result = addPassword(result, {
      description,
      domain,
      username,
      password,
      isStarred: false,
    });
  }

  return result;
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Export vault passwords to CSV format.
 */
export function exportCSV(vault: Vault): string {
  const header = 'description,domain,username,password\n';
  const rows = Object.values(vault.passwords)
    .map((e) => {
      const escape = (s: string) => `"${s.replace(/"/g, '""')}"`;
      return [escape(e.description), escape(e.domain), escape(e.username), escape(e.password)].join(',');
    })
    .join('\n');
  return header + rows;
}

/**
 * Export the full vault as a formatted JSON string.
 */
export function exportJSON(vault: Vault): string {
  return JSON.stringify(vault, null, 2);
}
