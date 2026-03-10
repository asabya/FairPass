/**
 * Pure vault CRUD operations — no browser-specific dependencies (no idb, no fhe, no storacha).
 * Safe to import in service workers and any other context.
 */

import type { Vault, PasswordEntry, NoteEntry } from '../types/index.ts';

// ── Factory ──────────────────────────────────────────────────────────────────

export function emptyVault(): Vault {
  return {
    version: 0,
    passwords: {},
    notes: {},
    updatedAt: Date.now(),
  };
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

export function parseCSVLine(line: string): string[] {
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
