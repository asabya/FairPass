/**
 * Recovery key — mnemonic-based backup and restore.
 *
 * Generates a 24-word mnemonic directly from the WebAuthn-derived seed so the
 * user can restore access on a fresh browser or after losing their authenticator.
 *
 * The mnemonic encodes the seed itself (32 bytes + 1 checksum byte = 264 bits
 * = 24 × 11-bit BIP-39 word indices). Recovering from the mnemonic returns the
 * exact same seed, so the same AES key is derived and the vault can be decrypted.
 */

import { sha256 } from '@noble/hashes/sha2.js';

import { WORDLIST } from './wordlist.js';

/**
 * Generate a 24-word mnemonic from a 32-byte seed.
 *
 * The seed is encoded directly (not HKDF'd) so that recovery returns the
 * exact same seed. A 1-byte SHA-256 checksum is appended to fill 33 bytes
 * (264 bits = 24 × 11-bit indices).
 */
export function generateMnemonic(seed: Uint8Array): string[] {
  if (seed.length !== 32) {
    throw new Error('Seed must be exactly 32 bytes.');
  }

  // 32 bytes seed + 1 byte checksum = 33 bytes = 264 bits = 24 × 11-bit indices
  const checksum = sha256(seed)[0]!;
  const material = new Uint8Array(33);
  material.set(seed);
  material[32] = checksum;

  // Convert 33 bytes (264 bits) into 24 × 11-bit indices.
  // NOTE: We must mask bitBuffer after each extraction loop to discard
  // consumed bits. JS bitwise `<<` truncates to 32-bit signed integers,
  // so accumulated junk in the upper bits will overflow and corrupt the
  // lower (valid) bits after a few iterations.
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
    // Discard consumed bits to prevent 32-bit overflow on the next shift
    bitBuffer &= (1 << bitsInBuffer) - 1;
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
 * Re-derive the encryption seed from a 24-word mnemonic.
 *
 * Returns the exact same 32-byte seed that was used during registration,
 * so the same AES key is derived and the vault can be decrypted.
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

  // Pack 24 × 11-bit values into bytes.
  // Same overflow-prevention mask as in generateMnemonic (see note there).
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
    // Discard consumed bits to prevent 32-bit overflow on the next shift
    bitBuffer &= (1 << bitsInBuffer) - 1;
  }

  const material = new Uint8Array(bytes.slice(0, 33));
  const seed = material.slice(0, 32);
  const checksum = material[32]!;

  // Verify checksum
  const expectedChecksum = sha256(seed)[0]!;
  if (checksum !== expectedChecksum) {
    throw new Error(
      'Recovery key checksum mismatch. If this recovery key was generated before ' +
      'the latest update, it is unfortunately incompatible due to a bug in the ' +
      'original version. Please log in with your original passkey and generate ' +
      'a new recovery key from the vault settings.',
    );
  }

  return seed;
}
