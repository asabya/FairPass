import { test, expect } from '@playwright/test';
import { VirtualAuthenticator } from './helpers/virtual-authenticator';
import { completeSetup, clearState } from './helpers/setup-helper';

test.describe('Login Flow', () => {
  let authenticator: VirtualAuthenticator;

  test.beforeEach(async ({ page }) => {
    authenticator = new VirtualAuthenticator();
    await authenticator.setup(page);
    await clearState(page);

    // Run setup so we have a registered credential + storacha in localStorage
    await completeSetup(page, authenticator);
  });

  test.afterEach(async () => {
    await authenticator.teardown();
  });

  test('shows login screen after setup is complete', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Unlock Your Vault' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Use Biometric' })).toBeVisible();
    await expect(page.getByText('Use Recovery Key')).toBeVisible();
  });

  test('successful login navigates to vault', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Use Biometric' }).click();

    // Should show progress text during FHE init
    // The text changes from "Verifying identity..." to "Preparing your vault..."
    // Wait for vault to load — use heading to avoid ambiguity
    await expect(page.getByRole('heading', { name: 'passwords' })).toBeVisible({ timeout: 30_000 });

    // Verify we see the vault UI elements
    await expect(page.getByPlaceholder(/Search/)).toBeVisible();
  });

  test.skip('shows error when WebAuthn fails', async ({ page }) => {
    // Remove the virtual authenticator so WebAuthn will fail.
    await authenticator.teardown();

    await page.goto('/');

    // Clicking login will attempt WebAuthn which should fail without an authenticator.
    // The page may show a browser dialog, an error message, or the "Try Again" button.
    // We use page.evaluate to simulate a failed login attempt directly.
    await page.getByRole('button', { name: 'Use Biometric' }).click();

    // Wait for either error text or retry button to appear.
    // When WebAuthn environment is disabled, the navigator.credentials.get() may
    // throw immediately or the browser may show a native dialog that auto-dismisses.
    await expect(
      page.getByText('Try Again').or(page.locator('.text-red-400')),
    ).toBeVisible({ timeout: 15_000 });
  });
});
