/**
 * Message type definitions for chrome.runtime communication
 * between popup, background service worker, content scripts, and offscreen document.
 */

// ── Message action types ────────────────────────────────────────────────────

export const MSG = {
  // Vault lifecycle
  UNLOCK_VAULT: 'UNLOCK_VAULT',
  LOCK_VAULT: 'LOCK_VAULT',
  GET_VAULT: 'GET_VAULT',
  GET_VAULT_STATUS: 'GET_VAULT_STATUS',
  LOAD_VAULT: 'LOAD_VAULT',
  SAVE_VAULT: 'SAVE_VAULT',

  // Password operations
  SEARCH_PASSWORDS: 'SEARCH_PASSWORDS',
  GET_PASSWORDS_FOR_DOMAIN: 'GET_PASSWORDS_FOR_DOMAIN',

  // Autofill
  AUTOFILL: 'AUTOFILL',
  LOGIN_FORM_DETECTED: 'LOGIN_FORM_DETECTED',
  GET_CURRENT_TAB_DOMAIN: 'GET_CURRENT_TAB_DOMAIN',

  // FHE operations (background <-> offscreen)
  FHE_INIT: 'FHE_INIT',
  FHE_PROGRESS: 'FHE_PROGRESS',
  FHE_ENCRYPT: 'FHE_ENCRYPT',
  FHE_DECRYPT: 'FHE_DECRYPT',
  FHE_READY: 'FHE_READY',
  FHE_DESTROY: 'FHE_DESTROY',

  // Clipboard
  COPY_TO_CLIPBOARD: 'COPY_TO_CLIPBOARD',
} as const;

export type MessageAction = (typeof MSG)[keyof typeof MSG];

// ── Message payloads ────────────────────────────────────────────────────────

export interface UnlockVaultMessage {
  action: typeof MSG.UNLOCK_VAULT;
  seed: number[]; // Uint8Array serialised as number[]
}

export interface LockVaultMessage {
  action: typeof MSG.LOCK_VAULT;
}

export interface GetVaultMessage {
  action: typeof MSG.GET_VAULT;
}

export interface GetVaultStatusMessage {
  action: typeof MSG.GET_VAULT_STATUS;
}

export interface SearchPasswordsMessage {
  action: typeof MSG.SEARCH_PASSWORDS;
  query: string;
}

export interface GetPasswordsForDomainMessage {
  action: typeof MSG.GET_PASSWORDS_FOR_DOMAIN;
  domain: string;
}

export interface AutofillMessage {
  action: typeof MSG.AUTOFILL;
  username: string;
  password: string;
}

export interface LoginFormDetectedMessage {
  action: typeof MSG.LOGIN_FORM_DETECTED;
  domain: string;
  hasUsername: boolean;
  hasPassword: boolean;
}

export interface GetCurrentTabDomainMessage {
  action: typeof MSG.GET_CURRENT_TAB_DOMAIN;
}

export interface FheInitMessage {
  action: typeof MSG.FHE_INIT;
  seed: number[];
}

export interface FheProgressMessage {
  action: typeof MSG.FHE_PROGRESS;
  progress: number;
}

export interface FheEncryptMessage {
  action: typeof MSG.FHE_ENCRYPT;
  id: string;
  plaintext: string;
}

export interface FheDecryptMessage {
  action: typeof MSG.FHE_DECRYPT;
  id: string;
  ciphertext: number[];
}

export interface FheReadyMessage {
  action: typeof MSG.FHE_READY;
}

export interface FheDestroyMessage {
  action: typeof MSG.FHE_DESTROY;
}

export interface LoadVaultMessage {
  action: typeof MSG.LOAD_VAULT;
}

export interface SaveVaultMessage {
  action: typeof MSG.SAVE_VAULT;
  vault: import('@shared/types/index').Vault;
}

export interface CopyToClipboardMessage {
  action: typeof MSG.COPY_TO_CLIPBOARD;
  text: string;
}

export type ExtensionMessage =
  | UnlockVaultMessage
  | LockVaultMessage
  | GetVaultMessage
  | GetVaultStatusMessage
  | SearchPasswordsMessage
  | GetPasswordsForDomainMessage
  | AutofillMessage
  | LoginFormDetectedMessage
  | GetCurrentTabDomainMessage
  | FheInitMessage
  | FheProgressMessage
  | FheEncryptMessage
  | FheDecryptMessage
  | FheReadyMessage
  | FheDestroyMessage
  | CopyToClipboardMessage
  | LoadVaultMessage
  | SaveVaultMessage;

// ── Response types ──────────────────────────────────────────────────────────

export interface MessageResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}
