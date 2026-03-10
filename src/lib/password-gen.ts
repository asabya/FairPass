import type { GeneratorOptions } from '../types/index';

const LOWERCASE = 'abcdefghijklmnopqrstuvwxyz';
const UPPERCASE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DIGITS = '0123456789';
const SYMBOLS = '!@#$%^&*()-_=+[]{}|;:,.<>?';

/**
 * Returns a cryptographically secure random integer in [0, max).
 */
function secureRandInt(max: number): number {
  const array = new Uint32Array(1);
  // Rejection sampling to avoid modulo bias
  const limit = 0x100000000 - (0x100000000 % max);
  let value: number;
  do {
    crypto.getRandomValues(array);
    value = array[0]!;
  } while (value >= limit);
  return value % max;
}

/**
 * Pick `count` characters from `charset`, optionally without repeats.
 */
function pickChars(charset: string, count: number, allowRepeat: boolean, exclude: Set<string>): string[] {
  const result: string[] = [];
  const available = allowRepeat ? charset : charset.split('').filter(c => !exclude.has(c)).join('');

  for (let i = 0; i < count; i++) {
    const pool = allowRepeat ? charset : available.split('').filter(c => !result.includes(c)).join('');
    if (pool.length === 0) break;
    const idx = secureRandInt(pool.length);
    result.push(pool[idx]!);
  }
  return result;
}

/**
 * Shuffle an array in-place using Fisher-Yates with secure randomness.
 */
function secureShuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = secureRandInt(i + 1);
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Generate a password with the given options, mirroring the Go generator logic:
 * - numDigits and numSymbols are drawn first (mandatory slots)
 * - remaining slots are filled from the allowed letter charset
 * - all slots are shuffled before joining
 */
export function generatePassword(options: GeneratorOptions): string {
  const { length, numDigits, numSymbols, noUpper, allowRepeat } = options;

  const letterCharset = noUpper ? LOWERCASE : LOWERCASE + UPPERCASE;

  const used = new Set<string>();

  const digitChars = pickChars(DIGITS, numDigits, allowRepeat, used);
  if (!allowRepeat) digitChars.forEach(c => used.add(c));

  const symbolChars = pickChars(SYMBOLS, numSymbols, allowRepeat, used);
  if (!allowRepeat) symbolChars.forEach(c => used.add(c));

  const remainingCount = Math.max(0, length - digitChars.length - symbolChars.length);
  const letterChars = pickChars(letterCharset, remainingCount, allowRepeat, used);

  const allChars = [...digitChars, ...symbolChars, ...letterChars];
  secureShuffle(allChars);

  return allChars.join('');
}

/**
 * Evaluate password strength based on length, character variety, and entropy.
 * Returns 'weak' | 'fair' | 'strong' | 'excellent'.
 */
export function getStrength(password: string): 'weak' | 'fair' | 'strong' | 'excellent' {
  if (password.length === 0) return 'weak';

  let score = 0;

  // Length scoring
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (password.length >= 20) score += 1;
  if (password.length >= 32) score += 1;

  // Character variety
  if (/[a-z]/.test(password)) score += 1;
  if (/[A-Z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^a-zA-Z0-9]/.test(password)) score += 1;

  if (score <= 3) return 'weak';
  if (score <= 5) return 'fair';
  if (score <= 7) return 'strong';
  return 'excellent';
}

/**
 * Preset generator configurations.
 */
export const PRESETS: Record<string, GeneratorOptions> = {
  memorable: {
    length: 16,
    numDigits: 0,
    numSymbols: 0,
    noUpper: false,
    allowRepeat: true,
  },
  maximumSecurity: {
    length: 32,
    numDigits: Math.round(32 * 0.25),   // 8
    numSymbols: Math.round(32 * 0.25),  // 8
    noUpper: false,
    allowRepeat: true,
  },
  pin: {
    length: 6,
    numDigits: 6,
    numSymbols: 0,
    noUpper: true,
    allowRepeat: true,
  },
};

/**
 * Build default GeneratorOptions from a length value, applying the Go rule:
 * numDigits and numSymbols = 25% of length when the respective feature is enabled.
 */
export function defaultOptionsForLength(
  length: number,
  enableDigits = true,
  enableSymbols = true,
  noUpper = false,
  allowRepeat = true,
): GeneratorOptions {
  return {
    length,
    numDigits: enableDigits ? Math.round(length * 0.25) : 0,
    numSymbols: enableSymbols ? Math.round(length * 0.25) : 0,
    noUpper,
    allowRepeat,
  };
}
