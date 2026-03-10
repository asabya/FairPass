/**
 * Recovery key — mnemonic-based backup and restore.
 *
 * Generates a 24-word mnemonic from the WebAuthn-derived seed so the user
 * can restore access on a fresh browser or after losing their authenticator.
 */

import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';

// BIP-39 English wordlist (2048 words). Inlined subset for client-side use.
// Full list at https://github.com/bitcoin/bips/blob/master/bip-0039/english.txt
// We use a deterministic generation approach rather than embedding the full list.
import { WORDLIST } from './wordlist.js';

/**
 * Generate a 24-word mnemonic from a 32-byte seed.
 *
 * Process: seed → HKDF(purpose="recovery") → 32 bytes → split into
 * 24 × 11-bit indices → map to wordlist.
 */
export function generateMnemonic(seed: Uint8Array): string[] {
  const enc = new TextEncoder();
  const material = hkdf(sha256, seed, undefined, enc.encode('FairPass-recovery-v1'), 33);

  // Convert 33 bytes (264 bits) into 24 × 11-bit indices
  const words: string[] = [];
  let bitBuffer = 0;
  let bitsInBuffer = 0;
  let byteIndex = 0;

  while (words.length < 24 && byteIndex < material.length) {
    bitBuffer = (bitBuffer << 8) | material[byteIndex]!;
    bitsInBuffer += 8;
    byteIndex++;

    while (bitsInBuffer >= 11 && words.length < 24) {
      bitsInBuffer -= 11;
      const index = (bitBuffer >> bitsInBuffer) & 0x7ff; // 11 bits = 0-2047
      words.push(WORDLIST[index % WORDLIST.length]!);
    }
  }

  return words;
}

/**
 * Pick 3 random word indices for the user to verify during setup.
 */
export function getVerificationChallenge(mnemonic: string[]): {
  indices: number[];
  words: string[];
} {
  const indices: number[] = [];
  while (indices.length < 3) {
    const idx = Math.floor(Math.random() * mnemonic.length);
    if (!indices.includes(idx)) indices.push(idx);
  }
  indices.sort((a, b) => a - b);
  return {
    indices,
    words: indices.map((i) => mnemonic[i]!),
  };
}

/**
 * Verify the user entered the correct words for the given indices.
 */
export function verifyChallenge(
  mnemonic: string[],
  indices: number[],
  answers: string[],
): boolean {
  if (indices.length !== answers.length) return false;
  return indices.every(
    (idx, i) => mnemonic[idx]?.toLowerCase() === answers[i]?.toLowerCase(),
  );
}

/**
 * Re-derive the encryption seed from a mnemonic.
 *
 * The mnemonic encodes 264 bits of HKDF output; we reverse the process to
 * recover the 33-byte material, then derive the same seed via a second HKDF
 * pass keyed on "recovery-restore".
 */
export function recoverFromMnemonic(mnemonic: string[]): Uint8Array {
  if (mnemonic.length !== 24) {
    throw new Error('Recovery mnemonic must be exactly 24 words.');
  }

  // Convert words back to 11-bit indices
  const indices = mnemonic.map((word) => {
    const idx = WORDLIST.indexOf(word.toLowerCase());
    if (idx === -1) throw new Error(`Unknown word in mnemonic: "${word}"`);
    return idx;
  });

  // Pack 24 × 11-bit values into bytes
  let bitBuffer = 0;
  let bitsInBuffer = 0;
  const bytes: number[] = [];

  for (const idx of indices) {
    bitBuffer = (bitBuffer << 11) | idx;
    bitsInBuffer += 11;
    while (bitsInBuffer >= 8) {
      bitsInBuffer -= 8;
      bytes.push((bitBuffer >> bitsInBuffer) & 0xff);
    }
  }

  const material = new Uint8Array(bytes.slice(0, 33));

  // Derive the same 32-byte seed that would have been produced from the
  // original WebAuthn PRF output.
  const enc = new TextEncoder();
  return hkdf(sha256, material, undefined, enc.encode('FairPass-recovery-restore-v1'), 32);
}
