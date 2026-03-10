import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Vault } from '../../types/index';

// In-memory store for mock IDB
let idbStore: Record<string, unknown> = {};

// Mock idb module
vi.mock('idb', () => ({
  openDB: vi.fn(async () => ({
    get: vi.fn(async (_store: string, key: string) => idbStore[key]),
    put: vi.fn(async (_store: string, value: unknown, key: string) => {
      idbStore[key] = value;
    }),
  })),
}));

// Mock fhe module
vi.mock('../fhe', () => ({
  encrypt: vi.fn(async (text: string) => new TextEncoder().encode(text)),
  decrypt: vi.fn(async (data: Uint8Array) => new TextDecoder().decode(data)),
  isInitialized: vi.fn(() => true),
}));

// Mock storacha module
vi.mock('../storacha', () => ({
  uploadVault: vi.fn(async () => 'bafytest123'),
  downloadVault: vi.fn(async () => null),
  getVaultCid: vi.fn(() => null),
  isConfigured: vi.fn(() => false),
}));

import { loadVault, saveVault } from '../vault';
import * as fhe from '../fhe';
import * as storacha from '../storacha';

beforeEach(() => {
  vi.clearAllMocks();
  idbStore = {};
});

describe('vault persistence', () => {
  it('loadVault returns empty vault when IDB is empty', async () => {
    const vault = await loadVault();
    expect(vault.version).toBe(0);
    expect(Object.keys(vault.passwords)).toHaveLength(0);
    expect(Object.keys(vault.notes)).toHaveLength(0);
  });

  it('saveVault encrypts and writes to IDB', async () => {
    const vault: Vault = {
      version: 0,
      passwords: {},
      notes: {},
      updatedAt: Date.now(),
    };
    await saveVault(vault);
    expect(fhe.encrypt).toHaveBeenCalledOnce();
    // IDB should have received the encrypted data
    expect(idbStore['encrypted']).toBeDefined();
  });

  it('saveVault increments version', async () => {
    const vault: Vault = {
      version: 0,
      passwords: {},
      notes: {},
      updatedAt: Date.now(),
    };
    await saveVault(vault);
    // The encrypted data should contain version: 1
    const encrypted = idbStore['encrypted'] as Uint8Array;
    const json = new TextDecoder().decode(encrypted);
    const saved = JSON.parse(json) as Vault;
    expect(saved.version).toBe(1);
  });

  it('loadVault decrypts from IDB when data exists', async () => {
    // Pre-populate the store
    const vault: Vault = { version: 3, passwords: {}, notes: {}, updatedAt: 1000 };
    idbStore['encrypted'] = new TextEncoder().encode(JSON.stringify(vault));

    const loaded = await loadVault();
    expect(fhe.decrypt).toHaveBeenCalledOnce();
    expect(loaded.version).toBe(3);
  });

  it('saveVault calls uploadVault (fire-and-forget)', async () => {
    const vault: Vault = {
      version: 0,
      passwords: {},
      notes: {},
      updatedAt: Date.now(),
    };
    await saveVault(vault);
    expect(storacha.uploadVault).toHaveBeenCalled();
  });

  it('loadVault checks storacha for vault CID in background', async () => {
    await loadVault();
    expect(storacha.getVaultCid).toHaveBeenCalled();
  });
});
