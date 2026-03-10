/**
 * FHE Worker
 *
 * Runs in a Web Worker. Handles AES-256-GCM encryption/decryption using the
 * Web Crypto API. Structured so that TFHE (via WASM) can be swapped in later
 * without changing the message protocol.
 *
 * Key derivation: seed → HKDF-SHA-256 → AES-256-GCM CryptoKey
 */

type WorkerMessage =
  | { type: 'init'; seed: Uint8Array }
  | { type: 'encrypt'; id: string; plaintext: string }
  | { type: 'decrypt'; id: string; ciphertext: Uint8Array }
  | { type: 'destroy' };

type WorkerResponse =
  | { type: 'init-progress'; progress: number }
  | { type: 'init-done' }
  | { type: 'encrypted'; id: string; data: Uint8Array }
  | { type: 'decrypted'; id: string; data: string }
  | { type: 'error'; id?: string; message: string };

const IV_LENGTH = 12; // bytes for AES-GCM

let aesKey: CryptoKey | null = null;

/** Derive an AES-256-GCM key from a seed using HKDF-SHA-256. */
async function deriveKey(seed: Uint8Array): Promise<CryptoKey> {
  // Import the seed as raw key material for HKDF.
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    seed as BufferSource,
    { name: 'HKDF' },
    false,
    ['deriveKey'],
  );

  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      // Static salt is fine here; the seed itself is high-entropy.
      salt: new TextEncoder().encode('FairPass-FHE-Salt-v1'),
      info: new TextEncoder().encode('AES-256-GCM encryption key'),
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false, // not extractable
    ['encrypt', 'decrypt'],
  );
}

function send(msg: WorkerResponse): void {
  self.postMessage(msg);
}

async function handleInit(seed: Uint8Array): Promise<void> {
  try {
    // Simulate multi-step progress so the UI pattern works when TFHE arrives.
    send({ type: 'init-progress', progress: 10 });
    await new Promise<void>((r) => setTimeout(r, 20));

    send({ type: 'init-progress', progress: 40 });
    aesKey = await deriveKey(seed);

    send({ type: 'init-progress', progress: 80 });
    await new Promise<void>((r) => setTimeout(r, 10));

    send({ type: 'init-progress', progress: 100 });
    send({ type: 'init-done' });
  } catch (err) {
    send({ type: 'error', message: (err as Error).message });
  }
}

async function handleEncrypt(id: string, plaintext: string): Promise<void> {
  if (!aesKey) {
    send({ type: 'error', id, message: 'FHE worker not initialized' });
    return;
  }
  try {
    const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
    const encoded = new TextEncoder().encode(plaintext);
    const cipherBuf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      encoded,
    );

    // Pack as IV || ciphertext
    const result = new Uint8Array(IV_LENGTH + cipherBuf.byteLength);
    result.set(iv, 0);
    result.set(new Uint8Array(cipherBuf), IV_LENGTH);

    send({ type: 'encrypted', id, data: result });
  } catch (err) {
    send({ type: 'error', id, message: (err as Error).message });
  }
}

async function handleDecrypt(id: string, ciphertext: Uint8Array): Promise<void> {
  if (!aesKey) {
    send({ type: 'error', id, message: 'FHE worker not initialized' });
    return;
  }
  try {
    const iv = ciphertext.slice(0, IV_LENGTH);
    const data = ciphertext.slice(IV_LENGTH);
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      data,
    );
    const plaintext = new TextDecoder().decode(plainBuf);
    send({ type: 'decrypted', id, data: plaintext });
  } catch (err) {
    send({ type: 'error', id, message: (err as Error).message });
  }
}

self.addEventListener('message', (event: MessageEvent<WorkerMessage>) => {
  const msg = event.data;
  switch (msg.type) {
    case 'init':
      void handleInit(msg.seed);
      break;
    case 'encrypt':
      void handleEncrypt(msg.id, msg.plaintext);
      break;
    case 'decrypt':
      void handleDecrypt(msg.id, msg.ciphertext);
      break;
    case 'destroy':
      aesKey = null;
      break;
    default: {
      // Exhaustiveness guard — TypeScript will warn if a case is missed.
      const _exhaustive: never = msg;
      send({ type: 'error', message: `Unknown message type: ${JSON.stringify(_exhaustive)}` });
    }
  }
});
