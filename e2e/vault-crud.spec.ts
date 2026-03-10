import { test, expect } from '@playwright/test';
import { VirtualAuthenticator } from './helpers/virtual-authenticator';
import { setupAndLogin, clearState } from './helpers/setup-helper';

test.describe('Vault CRUD', () => {
  let authenticator: VirtualAuthenticator;

  test.beforeEach(async ({ page }) => {
    authenticator = new VirtualAuthenticator();
    await authenticator.setup(page);
    await clearState(page);
    await setupAndLogin(page, authenticator);
  });

  test.afterEach(async () => {
    await authenticator.teardown();
  });

  // ── Passwords ──────────────────────────────────────────────────────────────

  test('add a password entry', async ({ page }) => {
    // Click the "Add your first password" button (empty state)
    await page.getByRole('button', { name: 'Add your first password' }).click();

    // Fill the password form using labels
    await expect(page.getByRole('heading', { name: 'New Password' })).toBeVisible();
    await page.getByPlaceholder('example.com', { exact: true }).fill('github.com');
    await page.getByPlaceholder('you@example.com').fill('testuser');
    await page.getByPlaceholder('••••••••').fill('SecureP@ss123');
    await page.getByPlaceholder('Optional notes…').fill('My GitHub account');

    // Save
    await page.getByRole('button', { name: 'Save' }).click();

    // Verify the entry appears in the list
    await expect(page.getByText('github.com')).toBeVisible();
    await expect(page.getByText('testuser')).toBeVisible();
  });

  test('edit a password entry', async ({ page }) => {
    // First, add an entry
    await page.getByRole('button', { name: 'Add your first password' }).click();
    await page.getByPlaceholder('example.com', { exact: true }).fill('github.com');
    await page.getByPlaceholder('you@example.com').fill('testuser');
    await page.getByPlaceholder('••••••••').fill('SecureP@ss123');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('github.com')).toBeVisible();

    // Click the edit button (pencil icon)
    await page.getByTitle('Edit').click();

    // Should show "Edit Password" heading
    await expect(page.getByRole('heading', { name: 'Edit Password' })).toBeVisible();

    // Change the domain
    const domainInput = page.getByPlaceholder('example.com', { exact: true });
    await domainInput.clear();
    await domainInput.fill('gitlab.com');

    await page.getByRole('button', { name: 'Save' }).click();

    // Verify the updated entry
    await expect(page.getByText('gitlab.com')).toBeVisible();
    await expect(page.getByText('github.com')).not.toBeVisible();
  });

  test('delete a password entry', async ({ page }) => {
    // Add an entry
    await page.getByRole('button', { name: 'Add your first password' }).click();
    await page.getByPlaceholder('example.com', { exact: true }).fill('disposable.com');
    await page.getByPlaceholder('you@example.com').fill('tempuser');
    await page.getByPlaceholder('••••••••').fill('TempP@ss');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('disposable.com')).toBeVisible();

    // Click delete button
    await page.getByTitle('Delete').click();

    // Entry should be gone; empty state should re-appear
    await expect(page.getByText('disposable.com')).not.toBeVisible();
    await expect(page.getByText('No passwords yet')).toBeVisible();
  });

  test('star and unstar a password entry', async ({ page }) => {
    // Add an entry
    await page.getByRole('button', { name: 'Add your first password' }).click();
    await page.getByPlaceholder('example.com', { exact: true }).fill('starred.com');
    await page.getByPlaceholder('you@example.com').fill('staruser');
    await page.getByPlaceholder('••••••••').fill('StarP@ss');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('starred.com')).toBeVisible();

    // Click star button
    await page.getByTitle('Star').click();

    // Navigate to Starred section
    await page.getByRole('button', { name: 'Starred' }).first().click();

    // The entry should appear in Starred
    await expect(page.getByText('starred.com')).toBeVisible();

    // Unstar it
    await page.getByTitle('Unstar').click();

    // Should disappear from Starred view
    await expect(page.getByText('starred.com')).not.toBeVisible();
    await expect(page.getByText('No starred items yet')).toBeVisible();
  });

  // ── Notes ──────────────────────────────────────────────────────────────────

  test('add a note', async ({ page }) => {
    // Navigate to Notes section
    await page.getByRole('button', { name: 'Notes' }).first().click();
    await expect(page.getByText('No notes yet')).toBeVisible();

    // Click "Add your first note"
    await page.getByRole('button', { name: 'Add your first note' }).click();

    // Fill the note form
    await expect(page.getByRole('heading', { name: 'New Note' })).toBeVisible();
    await page.getByPlaceholder('My note title').fill('Test Note');
    await page.getByPlaceholder('Write your note here…').fill('This is a test note body.');

    // Save
    await page.getByRole('button', { name: 'Save' }).click();

    // Verify the note appears (use exact match)
    await expect(page.getByText('Test Note', { exact: true })).toBeVisible();
  });

  test('edit a note', async ({ page }) => {
    // Navigate to Notes and add one
    await page.getByRole('button', { name: 'Notes' }).first().click();
    await page.getByRole('button', { name: 'Add your first note' }).click();
    await page.getByPlaceholder('My note title').fill('Original Title');
    await page.getByPlaceholder('Write your note here…').fill('Original body.');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Original Title', { exact: true })).toBeVisible();

    // Edit
    await page.getByTitle('Edit').click();
    await expect(page.getByRole('heading', { name: 'Edit Note' })).toBeVisible();

    const titleInput = page.getByPlaceholder('My note title');
    await titleInput.clear();
    await titleInput.fill('Updated Title');
    await page.getByRole('button', { name: 'Save' }).click();

    // Verify
    await expect(page.getByText('Updated Title', { exact: true })).toBeVisible();
    await expect(page.getByText('Original Title')).not.toBeVisible();
  });

  test('delete a note', async ({ page }) => {
    // Navigate to Notes and add one
    await page.getByRole('button', { name: 'Notes' }).first().click();
    await page.getByRole('button', { name: 'Add your first note' }).click();
    await page.getByPlaceholder('My note title').fill('Deletable Note');
    await page.getByPlaceholder('Write your note here…').fill('Will be deleted.');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Deletable Note', { exact: true })).toBeVisible();

    // Delete
    await page.getByTitle('Delete').click();

    // Should be gone
    await expect(page.getByText('Deletable Note')).not.toBeVisible();
    await expect(page.getByText('No notes yet')).toBeVisible();
  });
});
