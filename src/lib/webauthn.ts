/**
 * WebAuthn + PRF-based key derivation for FairPass.
 *
 * Registration and login use the PRF extension to derive a deterministic seed
 * from the authenticator. When the browser/authenticator lacks PRF support, we
 * fall back to HKDF over the raw credential ID + user handle.
 */

import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import * as ed25519 from '@noble/ed25519';
import { sha512 } from '@noble/hashes/sha2.js';

// Wire up the sha512 hash required by @noble/ed25519 sync API.
ed25519.hashes.sha512 = sha512;

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const RP_ID = window.location.hostname || 'localhost';
const RP_NAME = 'FairPass';

/** Fixed PRF salt derived deterministically from the app name. */
const PRF_SALT: Uint8Array = (() => {
  const enc = new TextEncoder();
  return hkdf(sha256, enc.encode('FairPass'), undefined, enc.encode('prf-salt-v1'), 32);
})();

const LS_CREDENTIAL_ID = 'fairpass:credentialId';
const LS_DERIVATION_METHOD = 'fairpass:derivationMethod';

// ---------------------------------------------------------------------------
// Browser support helpers
// ---------------------------------------------------------------------------

/** Returns true when WebAuthn is available in the current browser. */
export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator.credentials?.create === 'function'
  );
}

/** Returns true when the PRF extension is supported. */
export async function isPRFSupported(): Promise<boolean> {
  if (!isWebAuthnSupported()) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/** Encode a Uint8Array to a base64url string (no padding). */
function toBase64URL(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

/** Decode a base64url string to a Uint8Array. */
function fromBase64URL(b64url: string): Uint8Array {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Convert an ArrayBuffer to Uint8Array. */
function toBytes(buf: ArrayBuffer): Uint8Array {
  return new Uint8Array(buf);
}

/**
 * Derive a 32-byte seed via HKDF-SHA-256 from the raw credential ID and user
 * handle. Used when PRF is unavailable.
 */
function fallbackDerive(rawCredentialId: Uint8Array, userHandle?: Uint8Array): Uint8Array {
  const enc = new TextEncoder();
  const ikm = userHandle
    ? new Uint8Array([...rawCredentialId, ...userHandle])
    : rawCredentialId;
  return hkdf(sha256, ikm, PRF_SALT, enc.encode('FairPass-fallback-seed-v1'), 32);
}

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

/**
 * Register a new WebAuthn credential for `username`.
 *
 * Returns the stored credential ID (base64url) and a 32-byte deterministic
 * seed suitable for key derivation.
 */
export async function register(
  username: string,
): Promise<{ credentialId: string; seed: Uint8Array }> {
  if (!isWebAuthnSupported()) {
    throw new Error('WebAuthn is not supported in this browser.');
  }

  const enc = new TextEncoder();
  const userId = crypto.getRandomValues(new Uint8Array(16));

  const challenge = crypto.getRandomValues(new Uint8Array(32));

  const createOptions: PublicKeyCredentialCreationOptions = {
    rp: { id: RP_ID, name: RP_NAME },
    user: {
      id: userId,
      name: username,
      displayName: username,
    },
    challenge,
    pubKeyCredParams: [
      { type: 'public-key', alg: -8 },   // Ed25519
      { type: 'public-key', alg: -7 },   // ES256
    ],
    authenticatorSelection: {
      residentKey: 'required',
      userVerification: 'required',
    },
    extensions: {
      // PRF extension — request evaluation with our fixed salt.
      // Cast needed because TypeScript DOM lib may not include PRF yet.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      prf: { eval: { first: PRF_SALT } } as any,
    },
    timeout: 60_000,
  };

  const credential = (await navigator.credentials.create({
    publicKey: createOptions,
  })) as PublicKeyCredential | null;

  if (!credential) throw new Error('Credential creation was cancelled or failed.');

  const rawId = toBytes(credential.rawId);
  const credentialId = toBase64URL(rawId);

  // Try to extract PRF output from the extension results.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const extResults = credential.getClientExtensionResults() as any;
  const prfOutput: ArrayBuffer | undefined = extResults?.prf?.results?.first;

  let seed: Uint8Array;
  let derivationMethod: 'prf' | 'fallback';

  if (prfOutput) {
    // PRF path: derive seed from the authenticator's PRF output.
    seed = hkdf(
      sha256,
      toBytes(prfOutput),
      PRF_SALT,
      enc.encode('FairPass-seed-v1'),
      32,
    );
    derivationMethod = 'prf';
  } else {
    // Fallback path: warn the user and derive from credential ID.
    console.warn(
      '[FairPass] PRF extension not supported by this authenticator. ' +
        'Falling back to credential-ID-based derivation. ' +
        'This is less secure: your seed is tied to the credential ID, not a hardware secret.',
    );
    seed = fallbackDerive(rawId, userId);
    derivationMethod = 'fallback';
  }

  localStorage.setItem(LS_CREDENTIAL_ID, credentialId);
  localStorage.setItem(LS_DERIVATION_METHOD, derivationMethod);

  return { credentialId, seed };
}

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------

/**
 * Authenticate with an existing WebAuthn credential.
 *
 * Returns a 32-byte seed identical to the one produced during registration.
 */
export async function login(): Promise<{ seed: Uint8Array }> {
  if (!isWebAuthnSupported()) {
    throw new Error('WebAuthn is not supported in this browser.');
  }

  const storedCredentialId = localStorage.getItem(LS_CREDENTIAL_ID);

  const enc = new TextEncoder();
  const challenge = crypto.getRandomValues(new Uint8Array(32));

  // If we have a real stored credential ID (base64url-encoded), use it to hint
  // the authenticator. Otherwise, use discoverable credentials (empty
  // allowCredentials) so the browser shows all available passkeys for this
  // site — this covers cache clear, new browser, and recovery-key login.
  const hasRealCredentialId = storedCredentialId && storedCredentialId !== 'recovered';
  const allowCredentials: PublicKeyCredentialDescriptor[] = hasRealCredentialId
    ? [{ id: fromBase64URL(storedCredentialId) as BufferSource, type: 'public-key' }]
    : [];

  const getOptions: PublicKeyCredentialRequestOptions = {
    challenge,
    rpId: RP_ID,
    allowCredentials,
    userVerification: 'required',
    extensions: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      prf: { eval: { first: PRF_SALT } } as any,
    },
    timeout: 60_000,
  };

  const assertion = (await navigator.credentials.get({
    publicKey: getOptions,
  })) as PublicKeyCredential | null;

  if (!assertion) throw new Error('Authentication was cancelled or failed.');

  const rawId = toBytes(assertion.rawId);
  const credentialId = toBase64URL(rawId);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const extResults = assertion.getClientExtensionResults() as any;
  const prfOutput: ArrayBuffer | undefined = extResults?.prf?.results?.first;

  const storedMethod = localStorage.getItem(LS_DERIVATION_METHOD) as 'prf' | 'fallback' | null;

  let seed: Uint8Array;
  let derivationMethod: 'prf' | 'fallback';

  if (prfOutput) {
    seed = hkdf(
      sha256,
      toBytes(prfOutput),
      PRF_SALT,
      enc.encode('FairPass-seed-v1'),
      32,
    );
    derivationMethod = 'prf';
  } else {
    if (storedMethod === 'prf') {
      throw new Error(
        'This authenticator previously used PRF but it is no longer available. ' +
          'Please use your recovery key instead.',
      );
    }
    console.warn(
      '[FairPass] PRF extension not supported. Using fallback derivation.',
    );
    // We need the user handle to reproduce the fallback seed. The assertion
    // response contains it when the RP stored it during registration.
    const assertionResponse = assertion.response as AuthenticatorAssertionResponse;
    const userHandle = assertionResponse.userHandle
      ? toBytes(assertionResponse.userHandle)
      : undefined;
    seed = fallbackDerive(rawId, userHandle);
    derivationMethod = 'fallback';
  }

  // Re-persist credential ID and derivation method — covers the case where
  // localStorage was cleared (cache clear, new browser) but the passkey still
  // exists in the platform authenticator.
  localStorage.setItem(LS_CREDENTIAL_ID, credentialId);
  localStorage.setItem(LS_DERIVATION_METHOD, derivationMethod);

  return { seed };
}

// ---------------------------------------------------------------------------
// DID Derivation
// ---------------------------------------------------------------------------

export interface DerivedKeyPair {
  privateKey: Uint8Array;
  publicKey: Uint8Array;
}

/**
 * Derive an Ed25519 key pair from the WebAuthn seed via HKDF-SHA-256.
 *
 * The DID integration with @ucanto will be layered on top later; for now we
 * return the raw key bytes.
 */
export async function deriveDID(seed: Uint8Array): Promise<DerivedKeyPair> {
  const enc = new TextEncoder();
  const privateKey = hkdf(
    sha256,
    seed,
    undefined,
    enc.encode('FairPass-ed25519-v1'),
    32,
  );
  const publicKey = ed25519.getPublicKey(privateKey);
  return { privateKey, publicKey };
}
