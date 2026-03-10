import { test, expect } from '@playwright/test';
import { VirtualAuthenticator } from './helpers/virtual-authenticator';
import { setupAndLogin, clearState } from './helpers/setup-helper';

test.describe('Search', () => {
  let authenticator: VirtualAuthenticator;

  test.beforeEach(async ({ page }) => {
    authenticator = new VirtualAuthenticator();
    await authenticator.setup(page);
    await clearState(page);
    await setupAndLogin(page, authenticator);

    // Add a few password entries for searching
    const entries = [
      { domain: 'github.com', username: 'devuser', password: 'Pass1!' },
      { domain: 'gitlab.com', username: 'devuser', password: 'Pass2!' },
      { domain: 'amazon.com', username: 'shopper', password: 'Pass3!' },
    ];

    for (const entry of entries) {
      // Click FAB (the fixed "Add password" button at bottom-right)
      await page.getByTitle('Add password').click();
      await page.getByPlaceholder('example.com', { exact: true }).fill(entry.domain);
      await page.getByPlaceholder('you@example.com').fill(entry.username);
      await page.getByPlaceholder('••••••••').fill(entry.password);
      await page.getByRole('button', { name: 'Save' }).click();
      // Wait for the entry to appear before adding the next
      await expect(page.getByText(entry.domain)).toBeVisible();
    }
  });

  test.afterEach(async () => {
    await authenticator.teardown();
  });

  test('filter passwords by domain', async ({ page }) => {
    const searchInput = page.getByPlaceholder(/Search/);
    await searchInput.fill('github');

    // Only github.com should be visible
    await expect(page.getByText('github.com')).toBeVisible();
    await expect(page.getByText('gitlab.com')).not.toBeVisible();
    await expect(page.getByText('amazon.com')).not.toBeVisible();
  });

  test('filter passwords by username', async ({ page }) => {
    const searchInput = page.getByPlaceholder(/Search/);
    await searchInput.fill('shopper');

    // Only amazon.com (with username "shopper") should be visible
    await expect(page.getByText('amazon.com')).toBeVisible();
    await expect(page.getByText('github.com')).not.toBeVisible();
    await expect(page.getByText('gitlab.com')).not.toBeVisible();
  });

  test('clear search shows all entries', async ({ page }) => {
    const searchInput = page.getByPlaceholder(/Search/);

    // Filter first
    await searchInput.fill('github');
    await expect(page.getByText('amazon.com')).not.toBeVisible();

    // Clear the search
    await searchInput.clear();

    // All entries should be visible again
    await expect(page.getByText('github.com')).toBeVisible();
    await expect(page.getByText('gitlab.com')).toBeVisible();
    await expect(page.getByText('amazon.com')).toBeVisible();
  });

  test('Cmd+K focuses search input', async ({ page }) => {
    const searchInput = page.getByPlaceholder(/Search/);

    // Click somewhere else first to make sure search is not focused
    await page.getByText('Passwords').first().click();

    // Press Cmd+K (Meta+K on Mac, Ctrl+K elsewhere)
    await page.keyboard.press('Meta+k');

    // The search input should be focused
    await expect(searchInput).toBeFocused();
  });
});
