import { describe, it, expect, beforeEach } from 'vitest';
import {
  saveCredentials,
  loadCredentials,
  isConfigured,
  getVaultCid,
} from '../storacha';

beforeEach(() => {
  localStorage.clear();
});

// ── saveCredentials / loadCredentials ────────────────────────────────────────

describe('saveCredentials / loadCredentials', () => {
  it('round-trip: save then load returns same data', () => {
    saveCredentials('mykey', 'myproof', 'did:key:z123');
    const loaded = loadCredentials();
    expect(loaded).toEqual({
      key: 'mykey',
      proof: 'myproof',
      spaceDID: 'did:key:z123',
    });
  });

  it('loadCredentials returns null when nothing saved', () => {
    const loaded = loadCredentials();
    expect(loaded).toBeNull();
  });

  it('malformed localStorage data returns null', () => {
    localStorage.setItem('fairpass:storacha:credentials', 'not valid json{{{');
    const loaded = loadCredentials();
    expect(loaded).toBeNull();
  });
});

// ── isConfigured ────────────────────────────────────────────────────────────

describe('isConfigured', () => {
  it('returns false when no credentials', () => {
    expect(isConfigured()).toBe(false);
  });

  it('returns true after saveCredentials', () => {
    saveCredentials('key', 'proof', 'did:key:z456');
    expect(isConfigured()).toBe(true);
  });
});

// ── getVaultCid ──────────────────────────────────────────────────────────────

describe('getVaultCid', () => {
  it('returns null when not set', () => {
    expect(getVaultCid()).toBeNull();
  });

  it('returns CID after it has been stored', () => {
    localStorage.setItem('fairpass:storacha:vaultCid', 'bafyabc123');
    expect(getVaultCid()).toBe('bafyabc123');
  });
});
