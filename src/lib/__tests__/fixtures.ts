import type { Vault, PasswordEntry, NoteEntry } from '../../types/index';

export function emptyVault(): Vault {
  return {
    version: 0,
    passwords: {},
    notes: {},
    updatedAt: Date.now(),
  };
}

/** Deterministic 32-byte seed for testing. */
export const sampleSeed = new Uint8Array(32).map((_, i) => i);

/** A second, different seed. */
export const sampleSeed2 = new Uint8Array(32).map((_, i) => 255 - i);

/** Valid CSV for import testing. */
export const sampleCSV = `description,domain,username,password
My Bank,bank.com,alice,hunter2
Email,mail.com,bob,s3cret
`;

export function samplePassword(): Omit<PasswordEntry, 'id' | 'createdAt' | 'updatedAt'> {
  return {
    domain: 'example.com',
    username: 'testuser',
    password: 'P@ssw0rd!',
    description: 'Test entry',
    isStarred: false,
  };
}

export function sampleNote(): Omit<NoteEntry, 'id' | 'createdAt' | 'updatedAt'> {
  return {
    title: 'My Note',
    message: 'This is a secret note.',
    isStarred: false,
  };
}
