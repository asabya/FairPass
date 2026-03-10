# FairPass

A decentralized password manager with fully homomorphic encryption (FHE), WebAuthn authentication, and IPFS-based storage via Storacha.

## Features

- **WebAuthn / Passkey Authentication** — Biometric or security key login with PRF extension for deterministic key derivation
- **FHE Encryption** — TFHE WASM for key-level homomorphic encryption, AES-256-GCM for vault data
- **Decentralized Storage** — Storacha (IPFS + UCAN) for encrypted vault backup and sync across devices
- **Recovery Key** — 24-word BIP-39 mnemonic for vault restoration when passkey is unavailable
- **Chrome Extension** — Manifest V3 extension with autofill, domain matching, and offscreen FHE processing
- **Local-First** — IndexedDB cache for instant access; Storacha sync is optional

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, TailwindCSS
- **Encryption**: TFHE WASM (Web Worker), AES-256-GCM, HKDF-SHA-256
- **Auth**: WebAuthn with PRF extension (@simplewebauthn)
- **Storage**: IndexedDB (local), Storacha/IPFS (remote)
- **Crypto**: @noble/hashes, @noble/ed25519

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). On first visit you'll create a passkey and optionally configure Storacha storage.

### Build

```bash
npm run build        # Web app → dist/
npm run ext:build    # Chrome extension → dist-extension/
```

### Test

```bash
npm run test         # Unit tests (Vitest)
npm run test:e2e     # E2E tests (Playwright, needs dev server)
npm run lint         # ESLint
```

### Chrome Extension

1. Run `npm run ext:build`
2. Open `chrome://extensions` → Enable Developer Mode
3. Click "Load unpacked" → Select `dist-extension/`

## How It Works

1. **Register** — Create a WebAuthn passkey; a deterministic 32-byte seed is derived via PRF (or HKDF fallback)
2. **FHE Init** — Seed → HKDF → AES-256-GCM key (in Web Worker). TFHE client key generated for key-level protection
3. **Vault** — Passwords and notes stored as encrypted blobs in IndexedDB, synced to Storacha/IPFS
4. **Recovery** — 24-word mnemonic encodes the seed directly; entering it restores full vault access

## Warning

FairPass is under active development and has not undergone a security audit. Use at your own risk.

## License

[MIT](LICENSE)
