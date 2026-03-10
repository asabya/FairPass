import { test, expect } from '@playwright/test';
import { VirtualAuthenticator } from './helpers/virtual-authenticator';
import { clearState } from './helpers/setup-helper';

test.describe('Setup Flow', () => {
  let authenticator: VirtualAuthenticator;

  test.beforeEach(async ({ page }) => {
    authenticator = new VirtualAuthenticator();
    await authenticator.setup(page);
    await clearState(page);
  });

  test.afterEach(async () => {
    await authenticator.teardown();
  });

  test('shows biometric setup screen on first visit', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Secure Your Vault' })).toBeVisible();
    await expect(page.getByText('Step 1 of 3')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Set Up Biometric' })).toBeVisible();
  });

  test('complete biometric registration and advance to step 2', async ({ page }) => {
    await page.goto('/');

    // First click reveals the username input
    await page.getByRole('button', { name: 'Set Up Biometric' }).click();
    await expect(page.getByPlaceholder('Choose a display name')).toBeVisible();

    // Fill username and register
    await page.getByPlaceholder('Choose a display name').fill('Test User');
    await page.getByRole('button', { name: 'Set Up Biometric' }).click();

    // Should advance to Step 2 (Storacha) after WebAuthn + FHE init
    await expect(page.getByText('Step 2 of 3')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('heading', { name: 'Connect Storage' })).toBeVisible();
  });

  test('button is disabled without username', async ({ page }) => {
    await page.goto('/');

    // Reveal username input
    await page.getByRole('button', { name: 'Set Up Biometric' }).click();

    // The button should be disabled when username is empty
    await expect(page.getByRole('button', { name: 'Set Up Biometric' })).toBeDisabled();
  });

  test('complete setup skipping storacha via localStorage', async ({ page }) => {
    await page.goto('/');

    // Step 1: Biometric
    await page.getByRole('button', { name: 'Set Up Biometric' }).click();
    await page.getByPlaceholder('Choose a display name').fill('Test User');
    await page.getByRole('button', { name: 'Set Up Biometric' }).click();
    await expect(page.getByText('Step 2 of 3')).toBeVisible({ timeout: 30_000 });

    // Inject storacha credentials to skip Step 2
    await page.evaluate(() => {
      localStorage.setItem(
        'fairpass:storacha:credentials',
        JSON.stringify({
          key: 'mock-key',
          proof: 'mock-proof',
          spaceDID: 'did:key:mock',
        }),
      );
    });

    // Reload — app sees setup as complete, shows Login
    await page.reload();
    await expect(
      page.getByRole('heading', { name: 'Unlock Your Vault' }),
    ).toBeVisible({ timeout: 10_000 });
  });
});
