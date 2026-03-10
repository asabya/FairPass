/**
 * Crypto Worker
 *
 * Runs in a Web Worker. Derives key material from a seed via HKDF-SHA-256.
 * Used to produce deterministic, purpose-scoped key material for encryption
 * keys, DID keys, and other derivations without exposing raw secrets on the
 * main thread.
 */

type CryptoWorkerMessage =
  | { type: 'derive'; id: string; seed: Uint8Array; purpose: string; length?: number }
  | { type: 'ping' };

type CryptoWorkerResponse =
  | { type: 'derived'; id: string; keyMaterial: Uint8Array }
  | { type: 'pong' }
  | { type: 'error'; id?: string; message: string };

function send(msg: CryptoWorkerResponse): void {
  self.postMessage(msg);
}

/**
 * Derive `length` bytes of key material from `seed` scoped to `purpose`.
 * Uses HKDF-SHA-256 so each purpose yields an independent key stream.
 */
async function deriveKeyMaterial(
  seed: Uint8Array,
  purpose: string,
  length: number,
): Promise<Uint8Array> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    seed as BufferSource,
    { name: 'HKDF' },
    false,
    ['deriveBits'],
  );

  const bits = await crypto.subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: new TextEncoder().encode('FairPass-CryptoWorker-Salt-v1'),
      info: new TextEncoder().encode(purpose),
    },
    keyMaterial,
    length * 8, // deriveBits works in bits
  );

  return new Uint8Array(bits);
}

async function handleDerive(
  id: string,
  seed: Uint8Array,
  purpose: string,
  length: number,
): Promise<void> {
  try {
    const keyMaterial = await deriveKeyMaterial(seed, purpose, length);
    send({ type: 'derived', id, keyMaterial });
  } catch (err) {
    send({ type: 'error', id, message: (err as Error).message });
  }
}

self.addEventListener('message', (event: MessageEvent<CryptoWorkerMessage>) => {
  const msg = event.data;
  switch (msg.type) {
    case 'derive':
      void handleDerive(msg.id, msg.seed, msg.purpose, msg.length ?? 32);
      break;
    case 'ping':
      send({ type: 'pong' });
      break;
    default: {
      const _exhaustive: never = msg;
      send({
        type: 'error',
        message: `Unknown message type: ${JSON.stringify(_exhaustive)}`,
      });
    }
  }
});
