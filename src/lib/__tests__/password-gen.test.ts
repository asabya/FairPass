import { describe, it, expect } from 'vitest';
import {
  generatePassword,
  getStrength,
  PRESETS,
  defaultOptionsForLength,
} from '../password-gen';
import type { GeneratorOptions } from '../../types/index';

// ── generatePassword ─────────────────────────────────────────────────────────

describe('generatePassword', () => {
  it('generates a password of specified length', () => {
    const opts: GeneratorOptions = {
      length: 20,
      numDigits: 2,
      numSymbols: 2,
      noUpper: false,
      allowRepeat: true,
    };
    const pw = generatePassword(opts);
    expect(pw.length).toBe(20);
  });

  it('includes at least the requested number of digits', () => {
    const opts: GeneratorOptions = {
      length: 20,
      numDigits: 5,
      numSymbols: 0,
      noUpper: false,
      allowRepeat: true,
    };
    const pw = generatePassword(opts);
    const digitCount = (pw.match(/[0-9]/g) || []).length;
    expect(digitCount).toBeGreaterThanOrEqual(5);
  });

  it('includes at least the requested number of symbols', () => {
    const opts: GeneratorOptions = {
      length: 20,
      numDigits: 0,
      numSymbols: 5,
      noUpper: false,
      allowRepeat: true,
    };
    const pw = generatePassword(opts);
    const symbolCount = (pw.match(/[^a-zA-Z0-9]/g) || []).length;
    expect(symbolCount).toBeGreaterThanOrEqual(5);
  });

  it('respects noUpper option (no uppercase letters)', () => {
    const opts: GeneratorOptions = {
      length: 30,
      numDigits: 0,
      numSymbols: 0,
      noUpper: true,
      allowRepeat: true,
    };
    const pw = generatePassword(opts);
    expect(pw).toBe(pw.toLowerCase());
    expect(/[A-Z]/.test(pw)).toBe(false);
  });

  it('respects allowRepeat=false option', () => {
    const opts: GeneratorOptions = {
      length: 10,
      numDigits: 2,
      numSymbols: 2,
      noUpper: false,
      allowRepeat: false,
    };
    const pw = generatePassword(opts);
    const chars = pw.split('');
    const unique = new Set(chars);
    expect(unique.size).toBe(chars.length);
  });

  it('works with PIN preset (digits only)', () => {
    const pw = generatePassword(PRESETS.pin);
    expect(pw.length).toBe(6);
    expect(/^\d+$/.test(pw)).toBe(true);
  });

  it('generates different passwords on successive calls (randomness)', () => {
    const opts: GeneratorOptions = {
      length: 20,
      numDigits: 4,
      numSymbols: 4,
      noUpper: false,
      allowRepeat: true,
    };
    const passwords = new Set<string>();
    for (let i = 0; i < 10; i++) {
      passwords.add(generatePassword(opts));
    }
    // At least some should differ (extremely unlikely all 10 are the same)
    expect(passwords.size).toBeGreaterThan(1);
  });

  it('handles edge case: length=1 with no digits/symbols', () => {
    const opts: GeneratorOptions = {
      length: 1,
      numDigits: 0,
      numSymbols: 0,
      noUpper: false,
      allowRepeat: true,
    };
    const pw = generatePassword(opts);
    expect(pw.length).toBe(1);
    expect(/[a-zA-Z]/.test(pw)).toBe(true);
  });

  it('handles edge case: numDigits equals length', () => {
    const opts: GeneratorOptions = {
      length: 8,
      numDigits: 8,
      numSymbols: 0,
      noUpper: true,
      allowRepeat: true,
    };
    const pw = generatePassword(opts);
    expect(pw.length).toBe(8);
    expect(/^\d+$/.test(pw)).toBe(true);
  });
});

// ── getStrength ──────────────────────────────────────────────────────────────

describe('getStrength', () => {
  it("returns 'weak' for empty string", () => {
    expect(getStrength('')).toBe('weak');
  });

  it("returns 'weak' for short simple passwords", () => {
    expect(getStrength('abc')).toBe('weak');
  });

  it("returns 'fair' for medium passwords with some variety", () => {
    // 8+ chars, lowercase + uppercase + digit = score 5
    expect(getStrength('Abcdef12')).toBe('fair');
  });

  it("returns 'strong' for longer passwords with variety", () => {
    // 12+ chars (2 length pts), lower + upper + digit + symbol = score 6
    expect(getStrength('Abcdef12!@ab')).toBe('strong');
  });

  it("returns 'excellent' for long complex passwords", () => {
    // 32+ chars = 4 length pts, lower + upper + digit + symbol = 4 variety pts = 8
    const pw = 'Abcdefghijklmnop1234567890!@#$%^';
    expect(getStrength(pw)).toBe('excellent');
  });
});

// ── PRESETS ──────────────────────────────────────────────────────────────────

describe('PRESETS', () => {
  it('has memorable preset with expected values', () => {
    expect(PRESETS.memorable).toBeDefined();
    expect(PRESETS.memorable.length).toBe(16);
    expect(PRESETS.memorable.numDigits).toBe(0);
    expect(PRESETS.memorable.numSymbols).toBe(0);
    expect(PRESETS.memorable.noUpper).toBe(false);
    expect(PRESETS.memorable.allowRepeat).toBe(true);
  });

  it('has maximumSecurity preset with expected values', () => {
    expect(PRESETS.maximumSecurity).toBeDefined();
    expect(PRESETS.maximumSecurity.length).toBe(32);
    expect(PRESETS.maximumSecurity.numDigits).toBe(8);
    expect(PRESETS.maximumSecurity.numSymbols).toBe(8);
    expect(PRESETS.maximumSecurity.noUpper).toBe(false);
  });

  it('has pin preset with expected values', () => {
    expect(PRESETS.pin).toBeDefined();
    expect(PRESETS.pin.length).toBe(6);
    expect(PRESETS.pin.numDigits).toBe(6);
    expect(PRESETS.pin.numSymbols).toBe(0);
    expect(PRESETS.pin.noUpper).toBe(true);
  });
});

// ── defaultOptionsForLength ──────────────────────────────────────────────────

describe('defaultOptionsForLength', () => {
  it('returns options with 25% digits and symbols by default', () => {
    const opts = defaultOptionsForLength(20);
    expect(opts.length).toBe(20);
    expect(opts.numDigits).toBe(5);
    expect(opts.numSymbols).toBe(5);
    expect(opts.noUpper).toBe(false);
    expect(opts.allowRepeat).toBe(true);
  });

  it('returns 0 digits when enableDigits is false', () => {
    const opts = defaultOptionsForLength(20, false);
    expect(opts.numDigits).toBe(0);
  });

  it('returns 0 symbols when enableSymbols is false', () => {
    const opts = defaultOptionsForLength(20, true, false);
    expect(opts.numSymbols).toBe(0);
  });

  it('respects noUpper parameter', () => {
    const opts = defaultOptionsForLength(16, true, true, true);
    expect(opts.noUpper).toBe(true);
  });
});
