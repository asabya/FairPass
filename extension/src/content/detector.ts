/**
 * Content script — Login form detector
 *
 * Detects password fields and nearby username inputs on the page.
 * Notifies the background service worker when a login form is found.
 * Listens for autofill instructions from the popup/background.
 */

import { MSG } from '../shared/messages';
import type { AutofillMessage } from '../shared/messages';
import { fillFields } from './autofill';

// ── Login form detection ────────────────────────────────────────────────────

interface DetectedForm {
  usernameField: HTMLInputElement | null;
  passwordField: HTMLInputElement | null;
}

function findLoginForms(): DetectedForm[] {
  const passwordFields = document.querySelectorAll<HTMLInputElement>(
    'input[type="password"]:not([aria-hidden="true"])',
  );

  const forms: DetectedForm[] = [];

  for (const passwordField of passwordFields) {
    if (!passwordField.offsetParent) continue; // skip hidden

    // Look for a username field near the password field
    const usernameField = findUsernameField(passwordField);

    forms.push({ usernameField, passwordField });
  }

  return forms;
}

function findUsernameField(
  passwordField: HTMLInputElement,
): HTMLInputElement | null {
  // Strategy 1: Look in the same <form>
  const form = passwordField.closest('form');
  if (form) {
    const candidates = form.querySelectorAll<HTMLInputElement>(
      'input[type="text"], input[type="email"], input[type="tel"], input:not([type])',
    );
    for (const candidate of candidates) {
      if (isLikelyUsername(candidate)) return candidate;
    }
  }

  // Strategy 2: Look at preceding siblings and nearby elements
  const allInputs = document.querySelectorAll<HTMLInputElement>(
    'input[type="text"], input[type="email"], input[type="tel"], input:not([type])',
  );

  let bestCandidate: HTMLInputElement | null = null;
  let bestDistance = Infinity;

  const pwRect = passwordField.getBoundingClientRect();

  for (const input of allInputs) {
    if (!input.offsetParent) continue;
    if (!isLikelyUsername(input)) continue;

    const rect = input.getBoundingClientRect();
    const distance = Math.abs(rect.top - pwRect.top) + Math.abs(rect.left - pwRect.left);

    if (distance < bestDistance) {
      bestDistance = distance;
      bestCandidate = input;
    }
  }

  return bestCandidate;
}

function isLikelyUsername(input: HTMLInputElement): boolean {
  const indicators = [
    input.type === 'email',
    /user|email|login|account|name/i.test(input.name),
    /user|email|login|account|name/i.test(input.id),
    /user|email|login|account|name/i.test(input.placeholder),
    /user|email|login|account|name/i.test(input.autocomplete),
  ];
  return indicators.some(Boolean);
}

// ── Notify background ───────────────────────────────────────────────────────

function notifyBackground(forms: DetectedForm[]): void {
  if (forms.length === 0) return;

  const domain = window.location.hostname;
  const hasUsername = forms.some((f) => f.usernameField !== null);
  const hasPassword = forms.some((f) => f.passwordField !== null);

  chrome.runtime.sendMessage({
    action: MSG.LOGIN_FORM_DETECTED,
    domain,
    hasUsername,
    hasPassword,
  });
}

// ── Listen for autofill instructions ────────────────────────────────────────

chrome.runtime.onMessage.addListener(
  (message: AutofillMessage, _sender, sendResponse) => {
    if (message.action === MSG.AUTOFILL) {
      const forms = findLoginForms();
      if (forms.length > 0) {
        const form = forms[0];
        fillFields(
          form.usernameField,
          form.passwordField,
          message.username,
          message.password,
        );
        sendResponse({ success: true });
      } else {
        sendResponse({ success: false, error: 'No login form found' });
      }
    }
    return false;
  },
);

// ── Initial scan + mutation observer ────────────────────────────────────────

function scan(): void {
  const forms = findLoginForms();
  notifyBackground(forms);
}

// Scan immediately
scan();

// Re-scan when DOM changes (SPA navigation, lazy-loaded forms)
const observer = new MutationObserver(() => {
  scan();
});

observer.observe(document.body, {
  childList: true,
  subtree: true,
});
