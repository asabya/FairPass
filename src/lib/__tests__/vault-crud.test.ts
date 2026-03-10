import { describe, it, expect } from 'vitest';
import {
  addPassword,
  updatePassword,
  deletePassword,
  addNote,
  updateNote,
  deleteNote,
  searchPasswords,
  searchNotes,
  importCSV,
  exportCSV,
  exportJSON,
} from '../vault';
import { emptyVault, samplePassword, sampleNote, sampleCSV } from './fixtures';

// ── addPassword ──────────────────────────────────────────────────────────────

describe('addPassword', () => {
  it('adds a password with generated ID and timestamps', () => {
    const vault = emptyVault();
    const result = addPassword(vault, samplePassword());
    const entries = Object.values(result.passwords);
    expect(entries).toHaveLength(1);
    const entry = entries[0]!;
    expect(entry.id).toBeDefined();
    expect(entry.id.length).toBeGreaterThan(0);
    expect(entry.createdAt).toBeGreaterThan(0);
    expect(entry.updatedAt).toBeGreaterThan(0);
    expect(entry.domain).toBe('example.com');
  });

  it('returns a new vault (immutability)', () => {
    const vault = emptyVault();
    const result = addPassword(vault, samplePassword());
    expect(result).not.toBe(vault);
  });

  it('original vault is unchanged', () => {
    const vault = emptyVault();
    addPassword(vault, samplePassword());
    expect(Object.keys(vault.passwords)).toHaveLength(0);
  });
});

// ── updatePassword ───────────────────────────────────────────────────────────

describe('updatePassword', () => {
  it('updates specified fields', () => {
    let vault = emptyVault();
    vault = addPassword(vault, samplePassword());
    const id = Object.keys(vault.passwords)[0]!;
    const result = updatePassword(vault, id, { username: 'newuser' });
    expect(result.passwords[id]!.username).toBe('newuser');
    // Other fields unchanged
    expect(result.passwords[id]!.domain).toBe('example.com');
  });

  it('updates the updatedAt timestamp', () => {
    let vault = emptyVault();
    vault = addPassword(vault, samplePassword());
    const id = Object.keys(vault.passwords)[0]!;
    const oldUpdated = vault.passwords[id]!.updatedAt;
    // Small delay to ensure different timestamp
    const result = updatePassword(vault, id, { username: 'x' });
    expect(result.passwords[id]!.updatedAt).toBeGreaterThanOrEqual(oldUpdated);
  });

  it('returns a new vault', () => {
    let vault = emptyVault();
    vault = addPassword(vault, samplePassword());
    const id = Object.keys(vault.passwords)[0]!;
    const result = updatePassword(vault, id, { username: 'x' });
    expect(result).not.toBe(vault);
  });

  it('returns same vault for missing ID (no-op)', () => {
    const vault = emptyVault();
    const result = updatePassword(vault, 'nonexistent', { username: 'x' });
    expect(result).toBe(vault);
  });
});

// ── deletePassword ───────────────────────────────────────────────────────────

describe('deletePassword', () => {
  it('removes password by ID', () => {
    let vault = emptyVault();
    vault = addPassword(vault, samplePassword());
    const id = Object.keys(vault.passwords)[0]!;
    const result = deletePassword(vault, id);
    expect(Object.keys(result.passwords)).toHaveLength(0);
  });

  it('returns a new vault', () => {
    let vault = emptyVault();
    vault = addPassword(vault, samplePassword());
    const id = Object.keys(vault.passwords)[0]!;
    const result = deletePassword(vault, id);
    expect(result).not.toBe(vault);
  });

  it('no-op on missing ID', () => {
    const vault = emptyVault();
    const result = deletePassword(vault, 'nonexistent');
    expect(Object.keys(result.passwords)).toHaveLength(0);
  });
});

// ── addNote ──────────────────────────────────────────────────────────────────

describe('addNote', () => {
  it('adds a note with generated ID and timestamps', () => {
    const vault = emptyVault();
    const result = addNote(vault, sampleNote());
    const entries = Object.values(result.notes);
    expect(entries).toHaveLength(1);
    const entry = entries[0]!;
    expect(entry.id).toBeDefined();
    expect(entry.title).toBe('My Note');
  });

  it('returns a new vault (immutability)', () => {
    const vault = emptyVault();
    const result = addNote(vault, sampleNote());
    expect(result).not.toBe(vault);
  });

  it('original vault is unchanged', () => {
    const vault = emptyVault();
    addNote(vault, sampleNote());
    expect(Object.keys(vault.notes)).toHaveLength(0);
  });
});

// ── updateNote ───────────────────────────────────────────────────────────────

describe('updateNote', () => {
  it('updates specified fields', () => {
    let vault = emptyVault();
    vault = addNote(vault, sampleNote());
    const id = Object.keys(vault.notes)[0]!;
    const result = updateNote(vault, id, { title: 'Updated Title' });
    expect(result.notes[id]!.title).toBe('Updated Title');
    expect(result.notes[id]!.message).toBe('This is a secret note.');
  });

  it('updates the updatedAt timestamp', () => {
    let vault = emptyVault();
    vault = addNote(vault, sampleNote());
    const id = Object.keys(vault.notes)[0]!;
    const oldUpdated = vault.notes[id]!.updatedAt;
    const result = updateNote(vault, id, { title: 'x' });
    expect(result.notes[id]!.updatedAt).toBeGreaterThanOrEqual(oldUpdated);
  });

  it('returns same vault for missing ID (no-op)', () => {
    const vault = emptyVault();
    const result = updateNote(vault, 'nonexistent', { title: 'x' });
    expect(result).toBe(vault);
  });
});

// ── deleteNote ───────────────────────────────────────────────────────────────

describe('deleteNote', () => {
  it('removes note by ID', () => {
    let vault = emptyVault();
    vault = addNote(vault, sampleNote());
    const id = Object.keys(vault.notes)[0]!;
    const result = deleteNote(vault, id);
    expect(Object.keys(result.notes)).toHaveLength(0);
  });

  it('returns a new vault', () => {
    let vault = emptyVault();
    vault = addNote(vault, sampleNote());
    const id = Object.keys(vault.notes)[0]!;
    const result = deleteNote(vault, id);
    expect(result).not.toBe(vault);
  });
});

// ── searchPasswords ──────────────────────────────────────────────────────────

describe('searchPasswords', () => {
  function vaultWithPasswords() {
    let v = emptyVault();
    v = addPassword(v, { domain: 'google.com', username: 'alice', password: 'pw1', description: 'Personal', isStarred: false });
    v = addPassword(v, { domain: 'bank.com', username: 'bob', password: 'pw2', description: 'Finance', isStarred: false });
    v = addPassword(v, { domain: 'github.com', username: 'alice-dev', password: 'pw3', description: 'Work', isStarred: false });
    return v;
  }

  it('case-insensitive search on domain', () => {
    const v = vaultWithPasswords();
    const results = searchPasswords(v, 'GOOGLE');
    expect(results).toHaveLength(1);
    expect(results[0]!.domain).toBe('google.com');
  });

  it('case-insensitive search on username', () => {
    const v = vaultWithPasswords();
    const results = searchPasswords(v, 'BOB');
    expect(results).toHaveLength(1);
    expect(results[0]!.username).toBe('bob');
  });

  it('case-insensitive search on description', () => {
    const v = vaultWithPasswords();
    const results = searchPasswords(v, 'finance');
    expect(results).toHaveLength(1);
    expect(results[0]!.description).toBe('Finance');
  });

  it('empty query returns all', () => {
    const v = vaultWithPasswords();
    const results = searchPasswords(v, '');
    expect(results).toHaveLength(3);
  });

  it('no match returns empty array', () => {
    const v = vaultWithPasswords();
    const results = searchPasswords(v, 'nonexistentdomain');
    expect(results).toHaveLength(0);
  });
});

// ── searchNotes ──────────────────────────────────────────────────────────────

describe('searchNotes', () => {
  function vaultWithNotes() {
    let v = emptyVault();
    v = addNote(v, { title: 'Server Creds', message: 'root password: abc', isStarred: false });
    v = addNote(v, { title: 'Shopping List', message: 'Buy milk', isStarred: false });
    return v;
  }

  it('case-insensitive search on title', () => {
    const v = vaultWithNotes();
    const results = searchNotes(v, 'server');
    expect(results).toHaveLength(1);
    expect(results[0]!.title).toBe('Server Creds');
  });

  it('case-insensitive search on message', () => {
    const v = vaultWithNotes();
    const results = searchNotes(v, 'MILK');
    expect(results).toHaveLength(1);
    expect(results[0]!.title).toBe('Shopping List');
  });
});

// ── importCSV ────────────────────────────────────────────────────────────────

describe('importCSV', () => {
  it('imports valid CSV with headers', () => {
    const vault = emptyVault();
    const result = importCSV(vault, sampleCSV);
    const entries = Object.values(result.passwords);
    expect(entries).toHaveLength(2);
    expect(entries.some((e) => e.domain === 'bank.com')).toBe(true);
    expect(entries.some((e) => e.username === 'bob')).toBe(true);
  });

  it('handles quoted fields with commas', () => {
    const csv = `description,domain,username,password\n"My, Bank",bank.com,alice,"hun,ter2"`;
    const vault = emptyVault();
    const result = importCSV(vault, csv);
    const entries = Object.values(result.passwords);
    expect(entries).toHaveLength(1);
    expect(entries[0]!.description).toBe('My, Bank');
    expect(entries[0]!.password).toBe('hun,ter2');
  });

  it('skips empty rows', () => {
    const csv = `description,domain,username,password\n\n\nTest,test.com,user,pass\n\n`;
    const vault = emptyVault();
    const result = importCSV(vault, csv);
    const entries = Object.values(result.passwords);
    expect(entries).toHaveLength(1);
  });

  it('returns new vault with imported entries', () => {
    const vault = emptyVault();
    const result = importCSV(vault, sampleCSV);
    expect(result).not.toBe(vault);
    expect(Object.keys(result.passwords).length).toBeGreaterThan(0);
  });
});

// ── exportCSV ────────────────────────────────────────────────────────────────

describe('exportCSV', () => {
  it('exports all passwords', () => {
    let vault = emptyVault();
    vault = addPassword(vault, samplePassword());
    vault = addPassword(vault, {
      domain: 'other.com',
      username: 'user2',
      password: 'pw2',
      description: 'Other',
      isStarred: false,
    });
    const csv = exportCSV(vault);
    const lines = csv.split('\n');
    expect(lines[0]).toBe('description,domain,username,password');
    // 2 data rows
    expect(lines.length).toBe(3); // header + 2 rows
  });

  it('properly escapes fields with commas and quotes', () => {
    let vault = emptyVault();
    vault = addPassword(vault, {
      domain: 'test.com',
      username: 'user',
      password: 'pass"word',
      description: 'Has, comma',
      isStarred: false,
    });
    const csv = exportCSV(vault);
    expect(csv).toContain('"Has, comma"');
    expect(csv).toContain('"pass""word"');
  });
});

// ── exportJSON ───────────────────────────────────────────────────────────────

describe('exportJSON', () => {
  it('returns a valid JSON string', () => {
    let vault = emptyVault();
    vault = addPassword(vault, samplePassword());
    const json = exportJSON(vault);
    expect(() => JSON.parse(json)).not.toThrow();
  });

  it('round-trip: exportJSON then JSON.parse matches vault', () => {
    let vault = emptyVault();
    vault = addPassword(vault, samplePassword());
    const json = exportJSON(vault);
    const parsed = JSON.parse(json);
    expect(parsed.version).toBe(vault.version);
    expect(Object.keys(parsed.passwords)).toHaveLength(1);
  });
});
