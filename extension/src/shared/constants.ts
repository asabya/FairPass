/**
 * Shared constants for the FairPass Chrome extension.
 */

// ── Storage keys ────────────────────────────────────────────────────────────

export const STORAGE_KEYS = {
  /** Encrypted vault blob in chrome.storage.local */
  VAULT_BLOB: 'fairpass_vault_blob',
  /** Storacha credentials */
  STORACHA_CREDS: 'fairpass_storacha_creds',
  /** Last activity timestamp for auto-lock */
  LAST_ACTIVITY: 'fairpass_last_activity',
  /** User preferences */
  PREFERENCES: 'fairpass_preferences',
} as const;

// ── Timeouts ────────────────────────────────────────────────────────────────

/** Auto-lock vault after 5 minutes of inactivity */
export const AUTO_LOCK_TIMEOUT = 5 * 60 * 1000;

/** Interval to check for auto-lock (every 30 seconds) */
export const AUTO_LOCK_CHECK_INTERVAL = 30 * 1000;

/** Timeout for FHE initialization (3 minutes) */
export const FHE_INIT_TIMEOUT = 3 * 60 * 1000;

// ── UI constants ────────────────────────────────────────────────────────────

/** Popup dimensions */
export const POPUP_WIDTH = 360;
export const POPUP_HEIGHT = 540;

/** Overlay z-index to stay above page content */
export const OVERLAY_Z_INDEX = 2147483647;

// ── Offscreen document ──────────────────────────────────────────────────────

export const OFFSCREEN_DOCUMENT_PATH = 'offscreen/index.html';
