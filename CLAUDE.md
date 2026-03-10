# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Development Commands

```bash
npm run dev              # Vite dev server (http://localhost:5173)
npm run build            # TypeScript check + production build → dist/
npm run lint             # ESLint
npm run test             # Vitest unit tests (single run)
npm run test:watch       # Vitest watch mode
npm run test:e2e         # Playwright E2E tests (needs dev server running)
npm run ext:dev          # Extension watch-mode build
npm run ext:build        # Extension production build → dist-extension/
npx tsc --noEmit         # Type-check only (fast, no build output)
npx vitest run -t "name" # Run a single test by name
```

Extension requires **two** Vite configs: `vite.config.extension.ts` (popup, service-worker, offscreen) and `vite.config.extension.content.ts` (content script as IIFE). Both run via `ext:build`.

## Architecture

### Encryption Pipeline

WebAuthn PRF → 32-byte seed → HKDF-SHA-256 → AES-256-GCM key (in Web Worker). TFHE WASM is loaded for key-level FHE protection but **vault data uses AES-GCM** (deterministic key from seed). The FHE worker (`src/workers/fhe.worker.ts`) runs in a dedicated Web Worker; `src/lib/fhe.ts` is the main-thread interface using UUID-correlated postMessage.

### Vault Storage

`vault-crud.ts` has pure CRUD functions (safe to import anywhere, no IO deps). `vault.ts` re-exports from `vault-crud.ts` and adds IO: `loadVault()` (IDB → Storacha sync), `saveVault()` (encrypt → IDB → async Storacha upload). Vault version increments on each save; remote wins if version is higher.

### Storacha (Decentralized Storage)

Credentials (Ed25519 key + UCAN delegation proof + space DID) stored in localStorage. Client uses in-memory store. `ensureClient()` initializes and calls `recoverVaultCid()` to auto-discover the latest vault CID from the space's upload list. Gateway: `https://{cid}.ipfs.w3s.link`.

### Recovery Key

24-word BIP-39 mnemonic directly encodes the 32-byte seed + 1-byte SHA-256 checksum (33 bytes = 264 bits = 24 x 11-bit indices). `recoverFromMnemonic()` reverses this exactly. Both encode/decode functions mask `bitBuffer` after extraction to prevent JS 32-bit overflow corruption.

### Chrome Extension (Manifest V3)

Three execution contexts with different capabilities:
- **Popup** (`extension/src/popup/`): Ephemeral UI, shares `chrome-extension://` localStorage with offscreen
- **Service Worker** (`extension/src/background/`): Message router, in-memory vault cache, 5-min auto-lock
- **Offscreen Document** (`extension/src/offscreen/`): Hosts FHE Web Worker, handles LOAD_VAULT/SAVE_VAULT with Storacha

Data flow: Popup → `UNLOCK_VAULT` → SW → offscreen `FHE_INIT` → offscreen `LOAD_VAULT` → SW caches → popup displays.

Extension passkey RP origin differs from web app, so the seed differs. After recovery-key unlock, the working seed is cached in `chrome.storage.session` so subsequent biometric unlocks fall back to it.

Shared code uses `@shared` alias → resolves to `src/`. Extension tsconfig includes `../src/lib` for shared library imports.

### Key Constraints

- Vite requires `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` headers for TFHE WASM SharedArrayBuffer
- `tfhe` is excluded from Vite dep optimization (WASM)
- Content scripts must be IIFE format (separate Vite config)
- Extension offscreen document has full browser APIs (Workers, IDB, localStorage, fetch)
- Service worker cannot use Web Workers, IDB, or localStorage directly

## Test Configuration

- **Unit tests**: Vitest with happy-dom environment, `fake-indexeddb` for IDB mocking (setup in `vitest.setup.ts`)
- **E2E tests**: Playwright with Chromium only, single worker, 60s timeout
- Tests are in `src/lib/__tests__/`, `src/hooks/__tests__/`, and `e2e/`

## Code Style

- React 19 + TypeScript strict mode (no unused vars/params)
- TailwindCSS dark theme (gray-950 bg, indigo-600 accents)
- Hooks pattern: `useAuth`, `useVault`, `useStoracha` manage async state
- Vault CRUD follows immutable pattern (return new Vault objects)
- Extension messages defined in `extension/src/shared/messages.ts` with `MSG` constant enum
