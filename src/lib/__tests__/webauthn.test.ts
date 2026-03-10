import { describe, it, expect } from 'vitest';
import { deriveDID } from '../webauthn';
import { sampleSeed, sampleSeed2 } from './fixtures';

describe('deriveDID', () => {
  it('returns privateKey and publicKey', async () => {
    const result = await deriveDID(sampleSeed);
    expect(result.privateKey).toBeDefined();
    expect(result.publicKey).toBeDefined();
  });

  it('privateKey is 32 bytes (Ed25519)', async () => {
    const result = await deriveDID(sampleSeed);
    expect(result.privateKey).toBeInstanceOf(Uint8Array);
    expect(result.privateKey.length).toBe(32);
  });

  it('publicKey is 32 bytes (Ed25519)', async () => {
    const result = await deriveDID(sampleSeed);
    expect(result.publicKey).toBeInstanceOf(Uint8Array);
    expect(result.publicKey.length).toBe(32);
  });

  it('is deterministic: same seed produces same keys', async () => {
    const r1 = await deriveDID(sampleSeed);
    const r2 = await deriveDID(sampleSeed);
    expect(r1.privateKey).toEqual(r2.privateKey);
    expect(r1.publicKey).toEqual(r2.publicKey);
  });

  it('different seed produces different keys', async () => {
    const r1 = await deriveDID(sampleSeed);
    const r2 = await deriveDID(sampleSeed2);
    expect(r1.privateKey).not.toEqual(r2.privateKey);
    expect(r1.publicKey).not.toEqual(r2.publicKey);
  });
});
