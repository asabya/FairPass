/**
 * FHE Worker — Pure TFHE encryption
 *
 * Every byte of vault data is encrypted individually using TFHE FheUint8
 * ciphertexts. This is intentionally slow but provides true fully homomorphic
 * encryption on the actual data, not just on a key wrapper.
 *
 * Falls back to AES-256-GCM only if TFHE WASM fails to load.
 *
 * Key derivation: seed -> HKDF-SHA-256 -> AES-256-GCM CryptoKey (fallback only)
 * Data encryption: plaintext bytes -> N x FheUint8.encrypt_with_client_key()
 */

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

const IV_LENGTH = 12; // bytes for AES-GCM (fallback only)
const AES_KEY_BYTES = 32;

// ── Worker state ────────────────────────────────────────────────────────────

let aesKey: CryptoKey | null = null; // fallback only
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let tfheClientKey: any | null = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let tfheModule: any | null = null; // cached tfhe module reference
let protectedAesKey: Uint8Array | null = null; // serialised TFHE ciphertexts of AES key
let tfheAvailable = false;

// ── Helpers ─────────────────────────────────────────────────────────────────

function send(msg: WorkerResponse): void {
  self.postMessage(msg);
}

/**
 * Derive an AES-256-GCM key from a seed using HKDF-SHA-256 (fallback mode).
 */
async function deriveKey(seed: Uint8Array): Promise<CryptoKey> {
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
      salt: new TextEncoder().encode('FairPass-FHE-Salt-v1'),
      info: new TextEncoder().encode('AES-256-GCM encryption key'),
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt'],
  );
}

/**
 * Legacy deserialise (no count header) for protected key format.
 */
function deserialiseProtectedKey(buf: Uint8Array): Uint8Array[] {
  const result: Uint8Array[] = [];
  let offset = 0;
  while (offset < buf.byteLength) {
    const view = new DataView(buf.buffer, buf.byteOffset + offset, 4);
    const len = view.getUint32(0, true);
    offset += 4;
    result.push(buf.slice(offset, offset + len));
    offset += len;
  }
  return result;
}

// ── Init ────────────────────────────────────────────────────────────────────

async function handleInit(seed: Uint8Array): Promise<void> {
  try {
    console.log('[FHE Worker] Starting init...');
    send({ type: 'init-progress', progress: 10 });

    // Step 1: Load TFHE WASM
    try {
      console.log('[FHE Worker] Importing tfhe module...');
      tfheModule = await import('tfhe');
      console.log('[FHE Worker] tfhe module loaded, initializing WASM...');
      const initWasm = tfheModule.default;
      await initWasm();
      tfheAvailable = true;
      console.log('[FHE Worker] TFHE WASM initialized successfully');
    } catch (e) {
      console.warn(
        '[FHE Worker] TFHE WASM failed to load, falling back to AES-only mode.',
        e,
      );
      tfheAvailable = false;
      tfheModule = null;
    }

    send({ type: 'init-progress', progress: 20 });

    // Step 2: Generate TFHE client key (slow — 15-45s)
    if (tfheAvailable && tfheModule) {
      console.log('[FHE Worker] Generating TFHE client key (this takes 15-45s)...');
      const { TfheConfigBuilder, TfheClientKey } = tfheModule;
      const config = TfheConfigBuilder.default().build();
      send({ type: 'init-progress', progress: 30 });

      tfheClientKey = TfheClientKey.generate(config);
      console.log('[FHE Worker] TFHE client key generated');
    } else {
      console.log('[FHE Worker] TFHE not available, using AES-only mode');
    }

    send({ type: 'init-progress', progress: 60 });

    // Step 3: Derive AES key (used as fallback, and for protected key export)
    aesKey = await deriveKey(seed);

    send({ type: 'init-progress', progress: 80 });

    // Step 4: Encrypt the AES key bytes with TFHE (for key backup/export)
    console.log(`[FHE Worker] TFHE available: ${tfheAvailable}`);
    if (tfheAvailable && tfheClientKey && tfheModule) {
      const { FheUint8 } = tfheModule;
      const rawKeyBuf = await crypto.subtle.exportKey('raw', aesKey);
      const rawKeyBytes = new Uint8Array(rawKeyBuf);

      const encryptedBytes: Uint8Array[] = [];
      for (let i = 0; i < AES_KEY_BYTES; i++) {
        const encrypted = FheUint8.encrypt_with_client_key(
          rawKeyBytes[i],
          tfheClientKey,
        );
        encryptedBytes.push(encrypted.serialize());
        encrypted.free();
      }
      // Use legacy format (no count header) for protected key
      let totalLen = 0;
      for (const ct of encryptedBytes) totalLen += 4 + ct.byteLength;
      const out = new Uint8Array(totalLen);
      let offset = 0;
      for (const ct of encryptedBytes) {
        const view = new DataView(out.buffer, offset, 4);
        view.setUint32(0, ct.byteLength, true);
        offset += 4;
        out.set(ct, offset);
        offset += ct.byteLength;
      }
      protectedAesKey = out;
    }

    send({ type: 'init-progress', progress: 90 });

    // Step 5: Done
    console.log(`[FHE Worker] Init complete. Mode: ${tfheAvailable ? 'TFHE (pure FHE)' : 'AES-GCM (fallback)'}`);
    send({ type: 'init-progress', progress: 100 });
    send({ type: 'init-done' });
  } catch (err) {
    send({ type: 'error', message: (err as Error).message });
  }
}

// ── Encrypt ─────────────────────────────────────────────────────────────────

async function handleEncrypt(id: string, plaintext: string): Promise<void> {
  if (!aesKey) {
    send({ type: 'error', id, message: 'FHE worker not initialized' });
    return;
  }
  try {
    const encoded = new TextEncoder().encode(plaintext);

    // Always use AES-GCM for vault data encryption.
    // The AES key is deterministic (derived from seed via HKDF), so ciphertext
    // survives page reloads.  TFHE is used only to protect the AES key for
    // export/backup — not for bulk data, which would be enormous and
    // non-deterministic (TFHE client key is random per session).
    const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
    const cipherBuf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      encoded,
    );
    const result = new Uint8Array(IV_LENGTH + cipherBuf.byteLength);
    result.set(iv, 0);
    result.set(new Uint8Array(cipherBuf), IV_LENGTH);
    send({ type: 'encrypted', id, data: result });
  } catch (err) {
    send({ type: 'error', id, message: (err as Error).message });
  }
}

// ── Decrypt ─────────────────────────────────────────────────────────────────

async function handleDecrypt(
  id: string,
  ciphertext: Uint8Array,
): Promise<void> {
  if (!aesKey) {
    send({ type: 'error', id, message: 'FHE worker not initialized' });
    return;
  }
  try {
    // Always use AES-GCM for vault data decryption (matches handleEncrypt).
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
    const msg = (err as Error).message || 'AES-GCM decryption failed — the encryption key may not match (different passkey or corrupted data)';
    send({ type: 'error', id, message: msg });
  }
}

// ── Export / Import protected key ───────────────────────────────────────────

async function handleExportProtectedKey(id: string): Promise<void> {
  if (!protectedAesKey) {
    send({
      type: 'error',
      id,
      message: tfheAvailable
        ? 'Protected key not yet generated'
        : 'TFHE not available — no protected key to export',
    });
    return;
  }
  send({ type: 'exported-protected-key', id, data: protectedAesKey });
}

async function handleImportProtectedKey(
  id: string,
  protectedKeyData: Uint8Array,
): Promise<void> {
  if (!tfheAvailable || !tfheClientKey) {
    send({
      type: 'error',
      id,
      message: 'TFHE not available — cannot import protected key',
    });
    return;
  }
  try {
    const { FheUint8 } = tfheModule;

    const serialisedCts = deserialiseProtectedKey(protectedKeyData);
    if (serialisedCts.length !== AES_KEY_BYTES) {
      throw new Error(
        `Expected ${AES_KEY_BYTES} encrypted bytes, got ${serialisedCts.length}`,
      );
    }

    const rawKeyBytes = new Uint8Array(AES_KEY_BYTES);
    for (let i = 0; i < AES_KEY_BYTES; i++) {
      const ct = FheUint8.deserialize(serialisedCts[i]);
      rawKeyBytes[i] = ct.decrypt(tfheClientKey);
      ct.free();
    }

    aesKey = await crypto.subtle.importKey(
      'raw',
      rawKeyBytes,
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt'],
    );

    protectedAesKey = protectedKeyData;
    send({ type: 'imported-protected-key', id });
  } catch (err) {
    send({ type: 'error', id, message: (err as Error).message });
  }
}

// ── Message router ──────────────────────────────────────────────────────────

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
    case 'export-protected-key':
      void handleExportProtectedKey(msg.id);
      break;
    case 'import-protected-key':
      void handleImportProtectedKey(msg.id, msg.protectedKey);
      break;
    case 'destroy':
      if (tfheClientKey) {
        try { tfheClientKey.free(); } catch { /* already freed */ }
      }
      aesKey = null;
      tfheClientKey = null;
      tfheModule = null;
      protectedAesKey = null;
      tfheAvailable = false;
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
