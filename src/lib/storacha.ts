/**
 * Storacha + UCAN integration
 *
 * Handles Storacha client initialization with user-provided credentials,
 * vault upload/download, and credential persistence in localStorage.
 *
 * Credentials (key, proof, spaceDID) are stored in localStorage under the
 * CREDENTIALS_KEY. A later step will encrypt these with a WebAuthn-derived key.
 */

import { create } from '@storacha/client';
import { StoreMemory } from '@storacha/client/stores/memory';
import { parse as parseProof } from '@storacha/client/proof';
import * as ed25519 from '@storacha/client/principal/ed25519';
import type { Client } from '@storacha/client';

// ── Constants ────────────────────────────────────────────────────────────────

const CREDENTIALS_KEY = 'fairpass:storacha:credentials';
const VAULT_CID_KEY = 'fairpass:storacha:vaultCid';

const LAST_SYNC_KEY = 'fairpass:storacha:lastSync';
const GATEWAY_BASE = 'https://{cid}.ipfs.w3s.link';

// ── Module state ─────────────────────────────────────────────────────────────

let _client: Client | null = null;

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Initialize the Storacha client with the user-provided agent key and UCAN
 * delegation proof.  After this call the client is ready to upload/download.
 *
 * @param key   Base64-encoded (multibase) Ed25519 agent private key
 * @param proof Base64-encoded CAR containing the UCAN delegation proof
 */
export async function initStoracha(key: string, proof: string): Promise<void> {
  // Parse the Ed25519 signer from the base64-encoded key
  const principal = ed25519.parse(key);

  // Create client with in-memory store so we don't touch disk/IndexedDB
  const client = await create({
    principal,
    store: new StoreMemory(),
  });

  // Parse the delegation proof from base64 CAR format
  const delegation = await parseProof(proof);

  // Register the delegation as a space and make it the current space
  const space = await client.addSpace(delegation);
  await client.setCurrentSpace(space.did());

  _client = client;

  console.info('[storacha] Client initialised. Agent DID:', principal.did());
  console.info('[storacha] Current space:', space.did());
}

/**
 * Upload an encrypted vault blob to Storacha.
 *
 * @param encryptedBlob The encrypted vault bytes
 * @returns The CID string of the uploaded content
 */
export async function uploadVault(encryptedBlob: Uint8Array): Promise<string> {
  const client = requireClient();

  // Copy into a plain ArrayBuffer so TypeScript's BlobPart union is satisfied
  // regardless of whether the underlying buffer is SharedArrayBuffer.
  const safeBuffer = encryptedBlob.buffer.slice(
    encryptedBlob.byteOffset,
    encryptedBlob.byteOffset + encryptedBlob.byteLength,
  ) as ArrayBuffer;
  const file = new File([safeBuffer], 'vault.bin', {
    type: 'application/octet-stream',
  });

  let cid;
  try {
    cid = await client.uploadFile(file);
  } catch (err: unknown) {
    // Log the full error chain so UCAN validation failures are visible.
    const e = err as Error & { cause?: unknown };
    console.error('[storacha] uploadFile error:', e.message);
    if (e.cause) console.error('[storacha] cause:', e.cause);
    console.error('[storacha] full error:', JSON.stringify(err, Object.getOwnPropertyNames(err as object), 2));
    throw err;
  }
  const cidStr = cid.toString();

  // Persist the current vault pointer
  localStorage.setItem(VAULT_CID_KEY, cidStr);
  recordSyncTime();

  return cidStr;
}

/**
 * Download an encrypted vault from Storacha by CID via the HTTP gateway.
 *
 * @param cid The CID string returned by uploadVault
 * @returns The encrypted vault bytes
 */
export async function downloadVault(cid: string): Promise<Uint8Array> {
  const url = GATEWAY_BASE.replace('{cid}', cid);

  let response: Response;
  try {
    response = await fetch(url);
  } catch (err) {
    throw new Error(
      `Network error fetching vault from gateway (${url}): ${String(err)}`,
    );
  }

  if (!response.ok) {
    throw new Error(
      `Gateway returned ${response.status} for CID ${cid}`,
    );
  }

  const buffer = await response.arrayBuffer();
  return new Uint8Array(buffer);
}

/**
 * Persist Storacha credentials to localStorage.
 */
export function saveCredentials(
  key: string,
  proof: string,
  spaceDID: string,
): void {
  localStorage.setItem(
    CREDENTIALS_KEY,
    JSON.stringify({ key, proof, spaceDID }),
  );
}

/**
 * Load Storacha credentials from localStorage.
 *
 * @returns Credentials object or null if not configured.
 */
export function loadCredentials(): {
  key: string;
  proof: string;
  spaceDID: string;
} | null {
  const raw = localStorage.getItem(CREDENTIALS_KEY);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      parsed !== null &&
      typeof parsed === 'object' &&
      'key' in parsed &&
      'proof' in parsed &&
      'spaceDID' in parsed &&
      typeof (parsed as Record<string, unknown>).key === 'string' &&
      typeof (parsed as Record<string, unknown>).proof === 'string' &&
      typeof (parsed as Record<string, unknown>).spaceDID === 'string'
    ) {
      return parsed as { key: string; proof: string; spaceDID: string };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Returns true when Storacha credentials are stored in localStorage.
 */
export function isConfigured(): boolean {
  return loadCredentials() !== null;
}

/**
 * Ensure the in-memory Storacha client is initialised.
 *
 * If `_client` is already set, returns true immediately.
 * Otherwise, attempts to re-initialise from persisted localStorage credentials.
 *
 * @returns true when the client is ready to use, false otherwise.
 */
export async function ensureClient(): Promise<boolean> {
  if (_client) return true;
  const creds = loadCredentials();
  if (!creds) return false;
  try {
    await initStoracha(creds.key, creds.proof);
    // If no vault CID in localStorage, try to recover from the space's upload list
    if (!getVaultCid()) {
      await recoverVaultCid();
    }
    return true;
  } catch (err) {
    console.error('[storacha] ensureClient failed:', err);
    return false;
  }
}

/**
 * Returns the last known vault CID stored in localStorage, or null.
 */
export function getVaultCid(): string | null {
  return localStorage.getItem(VAULT_CID_KEY);
}

/**
 * Clear all persisted Storacha credentials and vault CID.
 */
export function clearCredentials(): void {
  localStorage.removeItem(CREDENTIALS_KEY);
  localStorage.removeItem(VAULT_CID_KEY);
}

/**
 * Reset the in-memory Storacha client.
 */
export function resetClient(): void {
  _client = null;
}

/**
 * Record the current time as the last successful sync time.
 */
export function recordSyncTime(): void {
  localStorage.setItem(LAST_SYNC_KEY, String(Date.now()));
}

/**
 * Get the last successful sync time, or null if never synced.
 */
export function getLastSyncTime(): number | null {
  const raw = localStorage.getItem(LAST_SYNC_KEY);
  if (!raw) return null;
  const ts = Number(raw);
  return Number.isFinite(ts) ? ts : null;
}

/**
 * Recover the vault CID by listing uploads in the current Storacha space.
 * Picks the most recently updated upload. Persists the recovered CID.
 *
 * @returns The recovered CID string, or null if no uploads found.
 */
export async function recoverVaultCid(): Promise<string | null> {
  const client = requireClient();

  try {
    // Fetch recent uploads — pick the one with the latest updatedAt
    const list = await client.capability.upload.list({ size: 25 });
    if (list.results.length === 0) {
      console.info('[storacha] No uploads found in space');
      return null;
    }

    // Sort by updatedAt descending to find the latest vault
    const sorted = [...list.results].sort((a, b) => {
      const ta = new Date(a.updatedAt).getTime();
      const tb = new Date(b.updatedAt).getTime();
      return tb - ta;
    });

    const latest = sorted[0];
    const cid = latest.root.toString();
    localStorage.setItem(VAULT_CID_KEY, cid);
    console.info('[storacha] Recovered vault CID from space:', cid, '(updatedAt:', latest.updatedAt, ')');
    return cid;
  } catch (err) {
    console.warn('[storacha] Failed to list uploads for CID recovery:', err);
  }

  return null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function requireClient(): Client {
  if (!_client) {
    throw new Error(
      'Storacha client is not initialised. Call initStoracha() first.',
    );
  }
  return _client;
}
