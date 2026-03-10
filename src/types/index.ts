export interface GeneratorOptions {
  length: number;
  numDigits: number;
  numSymbols: number;
  noUpper: boolean;
  allowRepeat: boolean;
}

export interface PasswordEntry {
  id: string;
  domain: string;
  username: string;
  password: string;
  description: string;
  isStarred: boolean;
  createdAt: number;
  updatedAt: number;
  generatorOptions?: GeneratorOptions;
}

export interface NoteEntry {
  id: string;
  title: string;
  message: string;
  isStarred: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Vault {
  version: number;
  passwords: Record<string, PasswordEntry>;
  notes: Record<string, NoteEntry>;
  updatedAt: number;
}
