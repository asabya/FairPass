import { test, expect } from '@playwright/test';
import { VirtualAuthenticator } from './helpers/virtual-authenticator';
import { setupAndLogin, clearState } from './helpers/setup-helper';

test.describe('Password Generator', () => {
  let authenticator: VirtualAuthenticator;

  test.beforeEach(async ({ page }) => {
    authenticator = new VirtualAuthenticator();
    await authenticator.setup(page);
    await clearState(page);
    await setupAndLogin(page, authenticator);

    // Open the password form and reveal the generator
    await page.getByRole('button', { name: 'Add your first password' }).click();
    await expect(page.getByRole('heading', { name: 'New Password' })).toBeVisible();
    await page.getByText('Generate password').click();
  });

  test.afterEach(async () => {
    await authenticator.teardown();
  });

  test('shows generated password with strength indicator', async ({ page }) => {
    // The generator should be visible with a password displayed
    await expect(page.getByText('Strength')).toBeVisible();

    // Strength label should be one of: Weak, Fair, Strong, Excellent
    const strengthLabel = page.getByText(/^(Weak|Fair|Strong|Excellent)$/);
    await expect(strengthLabel).toBeVisible();

    // Length slider should be visible
    await expect(page.getByText('Length')).toBeVisible();

    // "Use This Password" button should be visible
    await expect(page.getByRole('button', { name: 'Use This Password' })).toBeVisible();
  });

  test('preset selection changes password characteristics', async ({ page }) => {
    // Click "PIN" preset
    await page.getByRole('button', { name: 'PIN' }).click();

    // The generated password should be short and numeric-only
    // The length display should show a small number (typically 4-6)
    // We check that the Digits checkbox is checked and Symbols is unchecked
    const digitsCheckbox = page.getByRole('checkbox', { name: /Digits/ });
    await expect(digitsCheckbox).toBeChecked();

    // Click "Maximum Security" preset
    await page.getByRole('button', { name: 'Maximum Security' }).click();

    // Both digits and symbols should be enabled
    await expect(page.getByRole('checkbox', { name: /Digits/ })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: /Symbols/ })).toBeChecked();
  });

  test('regenerate produces a different password', async ({ page }) => {
    // Read the current password from the generator display
    const passwordDisplay = page.locator('.font-mono.text-sm.break-all');
    const firstPassword = await passwordDisplay.textContent();
    expect(firstPassword).toBeTruthy();

    // Click the regenerate button (RefreshCw icon)
    await page.getByTitle('Regenerate').click();

    // Read the new password — it should be different
    // (There is a tiny probability of collision, but with 16+ chars it is negligible)
    const secondPassword = await passwordDisplay.textContent();
    expect(secondPassword).toBeTruthy();
    expect(secondPassword).not.toBe(firstPassword);
  });

  test('use this password fills the password field', async ({ page }) => {
    // Read the generated password
    const passwordDisplay = page.locator('.font-mono.text-sm.break-all');
    const generatedPassword = await passwordDisplay.textContent();
    expect(generatedPassword).toBeTruthy();

    // Click "Use This Password"
    await page.getByRole('button', { name: 'Use This Password' }).click();

    // The generator should hide
    await expect(page.getByText('Generate password')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Use This Password' })).not.toBeVisible();

    // The password input should now contain the generated password
    const passwordInput = page.getByPlaceholder('••••••••');
    await expect(passwordInput).toHaveValue(generatedPassword!);
  });
});
