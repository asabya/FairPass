/**
 * FHE main-thread interface
 *
 * Communicates with fhe.worker.ts via postMessage. The API surface is
 * intentionally shaped so TFHE (via WASM) can be swapped in on the worker
 * side without touching callers.
 *
 * All operations are async and Promise-based. Requests are correlated by a
 * UUID `id` so concurrent encrypt/decrypt calls never race.
 */

import FheWorker from '../workers/fhe.worker?worker';

// ── Types shared with the worker ─────────────────────────────────────────────

type WorkerMessage =
  | { type: 'init'; seed: Uint8Array }
  | { type: 'encrypt'; id: string; plaintext: string }
  | { type: 'decrypt'; id: string; ciphertext: Uint8Array }
  | { type: 'export-protected-key'; id: string }
  | { type: 'import-protected-key'; id: string; protectedKey: Uint8Array }
  | { type: 'destroy' };

type WorkerResponse =
  | { type: 'init-progress'; progress: number }
  | { type: 'init-done' }
  | { type: 'encrypted'; id: string; data: Uint8Array }
  | { type: 'decrypted'; id: string; data: string }
  | { type: 'exported-protected-key'; id: string; data: Uint8Array }
  | { type: 'imported-protected-key'; id: string }
  | { type: 'error'; id?: string; message: string };

// ── Module state ─────────────────────────────────────────────────────────────

let worker: Worker | null = null;
let initialized = false;

// Pending Promises keyed by correlation id.
type PendingResolve = (value: Uint8Array | string) => void;
type PendingReject = (reason: Error) => void;
const pending = new Map<string, { resolve: PendingResolve; reject: PendingReject }>();

let initResolve: (() => void) | null = null;
let initReject: ((reason: Error) => void) | null = null;
let progressCallback: ((progress: number) => void) | null = null;

// ── Helpers ───────────────────────────────────────────────────────────────────

function generateId(): string {
  return crypto.randomUUID();
}

function postToWorker(msg: WorkerMessage): void {
  if (!worker) throw new Error('FHE worker is not running');
  worker.postMessage(msg);
}

function handleWorkerMessage(event: MessageEvent<WorkerResponse>): void {
  const msg = event.data;

  switch (msg.type) {
    case 'init-progress':
      progressCallback?.(msg.progress);
      break;

    case 'init-done':
      initialized = true;
      initResolve?.();
      initResolve = null;
      initReject = null;
      break;

    case 'encrypted': {
      const p = pending.get(msg.id);
      if (p) {
        pending.delete(msg.id);
        p.resolve(msg.data);
      }
      break;
    }

    case 'decrypted': {
      const p = pending.get(msg.id);
      if (p) {
        pending.delete(msg.id);
        p.resolve(msg.data);
      }
      break;
    }

    case 'exported-protected-key': {
      const p = pending.get(msg.id);
      if (p) {
        pending.delete(msg.id);
        p.resolve(msg.data);
      }
      break;
    }

    case 'imported-protected-key': {
      const p = pending.get(msg.id);
      if (p) {
        pending.delete(msg.id);
        // Resolve with empty string as a sentinel for void-like responses
        p.resolve(new Uint8Array(0));
      }
      break;
    }

    case 'error': {
      const err = new Error(msg.message);
      if (msg.id) {
        const p = pending.get(msg.id);
        if (p) {
          pending.delete(msg.id);
          p.reject(err);
        }
      } else {
        // Init-phase error
        initReject?.(err);
        initResolve = null;
        initReject = null;
      }
      break;
    }

    default: {
      // Exhaustiveness guard
      const _exhaustive: never = msg;
      console.warn('FHE: unknown worker response', _exhaustive);
    }
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Initialise the FHE layer.
 *
 * Creates the worker, sends the seed, and waits for key derivation to finish.
 * `onProgress` receives values in [0, 100].
 */
export async function initFHE(
  seed: Uint8Array,
  onProgress?: (progress: number) => void,
): Promise<void> {
  if (initialized) return;

  progressCallback = onProgress ?? null;

  worker = new FheWorker();
  worker.addEventListener('message', handleWorkerMessage);
  worker.addEventListener('error', (ev) => {
    const err = new Error(`FHE worker error: ${ev.message}`);
    initReject?.(err);
    // Reject any in-flight requests.
    for (const { reject } of pending.values()) reject(err);
    pending.clear();
    initialized = false;
  });

  await new Promise<void>((resolve, reject) => {
    initResolve = resolve;
    initReject = reject;
    postToWorker({ type: 'init', seed });
  });
}

/**
 * Encrypt a plaintext string.
 * Returns a Uint8Array containing IV || AES-GCM ciphertext.
 */
export async function encrypt(plaintext: string): Promise<Uint8Array> {
  if (!initialized) throw new Error('FHE not initialized. Call initFHE() first.');
  const id = generateId();
  return new Promise<Uint8Array>((resolve, reject) => {
    pending.set(id, {
      resolve: resolve as PendingResolve,
      reject,
    });
    postToWorker({ type: 'encrypt', id, plaintext });
  });
}

/**
 * Decrypt a Uint8Array (IV || AES-GCM ciphertext) back to a string.
 */
export async function decrypt(ciphertext: Uint8Array): Promise<string> {
  if (!initialized) throw new Error('FHE not initialized. Call initFHE() first.');
  const id = generateId();
  return new Promise<string>((resolve, reject) => {
    pending.set(id, {
      resolve: resolve as PendingResolve,
      reject,
    });
    postToWorker({ type: 'decrypt', id, ciphertext });
  });
}

/**
 * Returns true if the FHE layer has been initialised.
 */
export function isInitialized(): boolean {
  return initialized;
}

/**
 * Export the TFHE-protected AES key.
 * Returns a Uint8Array of serialised FheUint8 ciphertexts.
 */
export async function exportProtectedKey(): Promise<Uint8Array> {
  if (!initialized) throw new Error('FHE not initialized. Call initFHE() first.');
  const id = generateId();
  return new Promise<Uint8Array>((resolve, reject) => {
    pending.set(id, {
      resolve: resolve as PendingResolve,
      reject,
    });
    postToWorker({ type: 'export-protected-key', id });
  });
}

/**
 * Import a TFHE-protected AES key, replacing the current key.
 * The worker will decrypt the TFHE ciphertexts and re-import the AES key.
 */
export async function importProtectedKey(protectedKey: Uint8Array): Promise<void> {
  if (!initialized) throw new Error('FHE not initialized. Call initFHE() first.');
  const id = generateId();
  return new Promise<void>((resolve, reject) => {
    pending.set(id, {
      resolve: () => resolve(),
      reject,
    });
    postToWorker({ type: 'import-protected-key', id, protectedKey });
  });
}

/**
 * Tear down the worker and reset all state.
 */
export function destroy(): void {
  if (worker) {
    postToWorker({ type: 'destroy' });
    worker.terminate();
    worker = null;
  }
  initialized = false;
  progressCallback = null;
  initResolve = null;
  initReject = null;
  // Reject any pending requests.
  for (const { reject } of pending.values()) {
    reject(new Error('FHE destroyed'));
  }
  pending.clear();
}
