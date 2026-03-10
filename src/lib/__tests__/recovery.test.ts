import { describe, it, expect } from 'vitest';
import {
  generateMnemonic,
  getVerificationChallenge,
  verifyChallenge,
  recoverFromMnemonic,
} from '../recovery';
import { WORDLIST } from '../wordlist';
import { sampleSeed, sampleSeed2 } from './fixtures';

// ── generateMnemonic ─────────────────────────────────────────────────────────

describe('generateMnemonic', () => {
  it('returns an array of 24 words', () => {
    const mnemonic = generateMnemonic(sampleSeed);
    expect(mnemonic).toHaveLength(24);
  });

  it('each word is from the WORDLIST', () => {
    const mnemonic = generateMnemonic(sampleSeed);
    for (const word of mnemonic) {
      expect(WORDLIST).toContain(word);
    }
  });

  it('is deterministic: same seed produces same mnemonic', () => {
    const m1 = generateMnemonic(sampleSeed);
    const m2 = generateMnemonic(sampleSeed);
    expect(m1).toEqual(m2);
  });

  it('different seed produces different mnemonic', () => {
    const m1 = generateMnemonic(sampleSeed);
    const m2 = generateMnemonic(sampleSeed2);
    expect(m1).not.toEqual(m2);
  });
});

// ── getVerificationChallenge ─────────────────────────────────────────────────

describe('getVerificationChallenge', () => {
  const mnemonic = generateMnemonic(sampleSeed);

  it('returns 3 indices', () => {
    const challenge = getVerificationChallenge(mnemonic);
    expect(challenge.indices).toHaveLength(3);
  });

  it('indices are unique', () => {
    const challenge = getVerificationChallenge(mnemonic);
    const unique = new Set(challenge.indices);
    expect(unique.size).toBe(3);
  });

  it('indices are sorted in ascending order', () => {
    // Run multiple times since it uses random
    for (let i = 0; i < 10; i++) {
      const challenge = getVerificationChallenge(mnemonic);
      const sorted = [...challenge.indices].sort((a, b) => a - b);
      expect(challenge.indices).toEqual(sorted);
    }
  });

  it('words match the mnemonic at those indices', () => {
    const challenge = getVerificationChallenge(mnemonic);
    for (let i = 0; i < challenge.indices.length; i++) {
      expect(challenge.words[i]).toBe(mnemonic[challenge.indices[i]!]);
    }
  });
});

// ── verifyChallenge ──────────────────────────────────────────────────────────

describe('verifyChallenge', () => {
  const mnemonic = generateMnemonic(sampleSeed);

  it('correct answers return true', () => {
    const { indices, words } = getVerificationChallenge(mnemonic);
    expect(verifyChallenge(mnemonic, indices, words)).toBe(true);
  });

  it('wrong answers return false', () => {
    const { indices } = getVerificationChallenge(mnemonic);
    expect(verifyChallenge(mnemonic, indices, ['wrong', 'bad', 'fake'])).toBe(false);
  });

  it('case-insensitive matching works', () => {
    const { indices, words } = getVerificationChallenge(mnemonic);
    const upperWords = words.map((w) => w.toUpperCase());
    expect(verifyChallenge(mnemonic, indices, upperWords)).toBe(true);
  });

  it('partial matches fail', () => {
    const { indices, words } = getVerificationChallenge(mnemonic);
    // Provide only 2 correct words and 1 wrong
    const partial = [words[0]!, words[1]!, 'wrongword'];
    expect(verifyChallenge(mnemonic, indices, partial)).toBe(false);
  });
});

// ── recoverFromMnemonic ──────────────────────────────────────────────────────

describe('recoverFromMnemonic', () => {
  it('produces a 32-byte result', () => {
    const mnemonic = generateMnemonic(sampleSeed);
    const recovered = recoverFromMnemonic(mnemonic);
    expect(recovered).toBeInstanceOf(Uint8Array);
    expect(recovered.length).toBe(32);
  });

  it('is deterministic: same mnemonic produces same result', () => {
    const mnemonic = generateMnemonic(sampleSeed);
    const r1 = recoverFromMnemonic(mnemonic);
    const r2 = recoverFromMnemonic(mnemonic);
    expect(r1).toEqual(r2);
  });

  it('throws error for wrong number of words', () => {
    expect(() => recoverFromMnemonic(['abandon'])).toThrow('exactly 24 words');
  });

  it('throws error for invalid words', () => {
    const badMnemonic = Array(24).fill('notavalidword');
    expect(() => recoverFromMnemonic(badMnemonic)).toThrow('Unknown word');
  });
});
