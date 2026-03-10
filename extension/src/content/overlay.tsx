/**
 * Shadow DOM overlay — suggestion panel near login form fields.
 *
 * Injected via shadow DOM to avoid style conflicts with the host page.
 */

import type { PasswordEntry } from '@shared/types/index';
import { MSG } from '../shared/messages';
import { fillFields } from './autofill';
import overlayStyles from './styles.css?inline';

// ── State ───────────────────────────────────────────────────────────────────

let shadowHost: HTMLDivElement | null = null;
let shadowRoot: ShadowRoot | null = null;

// ── Create shadow DOM container ─────────────────────────────────────────────

function createOverlayHost(): { host: HTMLDivElement; root: ShadowRoot } {
  const host = document.createElement('div');
  host.id = 'fairpass-overlay-host';
  host.style.position = 'absolute';
  host.style.zIndex = '2147483647';
  host.style.pointerEvents = 'none';
  document.body.appendChild(host);

  const root = host.attachShadow({ mode: 'closed' });

  // Inject styles
  const style = document.createElement('style');
  style.textContent = overlayStyles;
  root.appendChild(style);

  return { host, root };
}

function ensureOverlay(): ShadowRoot {
  if (!shadowHost || !shadowRoot) {
    const { host, root } = createOverlayHost();
    shadowHost = host;
    shadowRoot = root;
  }
  return shadowRoot;
}

// ── Position overlay near a field ───────────────────────────────────────────

function positionOverlay(
  anchorField: HTMLInputElement,
): void {
  if (!shadowHost) return;

  const rect = anchorField.getBoundingClientRect();
  shadowHost.style.left = `${rect.left + window.scrollX}px`;
  shadowHost.style.top = `${rect.bottom + window.scrollY + 4}px`;
  shadowHost.style.width = `${Math.max(rect.width, 280)}px`;
}

// ── Render suggestions ──────────────────────────────────────────────────────

function renderSuggestions(
  root: ShadowRoot,
  passwords: PasswordEntry[],
  usernameField: HTMLInputElement | null,
  passwordField: HTMLInputElement | null,
): void {
  // Remove old panel
  const existing = root.querySelector('.fairpass-panel');
  if (existing) existing.remove();

  if (passwords.length === 0) return;

  const panel = document.createElement('div');
  panel.className = 'fairpass-panel';
  panel.style.pointerEvents = 'auto';

  // Header
  const header = document.createElement('div');
  header.className = 'fairpass-header';
  header.textContent = 'FairPass';
  panel.appendChild(header);

  // Suggestions list
  for (const entry of passwords) {
    const item = document.createElement('div');
    item.className = 'fairpass-item';

    const icon = document.createElement('div');
    icon.className = 'fairpass-icon';
    icon.textContent = entry.domain.charAt(0).toUpperCase();
    item.appendChild(icon);

    const info = document.createElement('div');
    info.className = 'fairpass-info';

    const domain = document.createElement('div');
    domain.className = 'fairpass-domain';
    domain.textContent = entry.domain;
    info.appendChild(domain);

    const username = document.createElement('div');
    username.className = 'fairpass-username';
    username.textContent = entry.username;
    info.appendChild(username);

    item.appendChild(info);

    item.addEventListener('click', () => {
      fillFields(usernameField, passwordField, entry.username, entry.password);
      hideOverlay();
    });

    panel.appendChild(item);
  }

  root.appendChild(panel);
}

// ── Public API ──────────────────────────────────────────────────────────────

export function showOverlay(
  anchorField: HTMLInputElement,
  usernameField: HTMLInputElement | null,
  passwordField: HTMLInputElement | null,
): void {
  const root = ensureOverlay();
  positionOverlay(anchorField);

  // Request matching passwords from background
  const domain = window.location.hostname;
  void (async () => {
    try {
      const response = await chrome.runtime.sendMessage({
        action: MSG.GET_PASSWORDS_FOR_DOMAIN,
        domain,
      });
      if (response?.success && response.data) {
        const passwords = response.data as PasswordEntry[];
        if (passwords.length > 0) {
          renderSuggestions(root, passwords, usernameField, passwordField);
        }
      }
    } catch {
      // Extension context may not be available
    }
  })();
}

export function hideOverlay(): void {
  if (shadowHost) {
    shadowHost.remove();
    shadowHost = null;
    shadowRoot = null;
  }
}

// ── Auto-hide on outside click ──────────────────────────────────────────────

document.addEventListener('click', (e) => {
  if (shadowHost && !shadowHost.contains(e.target as Node)) {
    hideOverlay();
  }
});
