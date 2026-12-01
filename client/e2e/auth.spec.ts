import { test, expect } from '@playwright/test';
import { loginAs, logoutFromSidebar, TEST_ACCOUNTS } from './fixtures/auth';

test.describe('Authentication & Session Lifecycle E2E', () => {
  test('validates empty form and rejects invalid credentials', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /sign in to salesflow/i }).click();

    await expect(page.getByText(/please enter a valid email address/i)).toBeVisible();
    await expect(page.getByText(/password is required/i)).toBeVisible();

    await page.getByLabel(/email address/i).fill(TEST_ACCOUNTS.companyAdmin.email);
    await page.getByLabel(/^password/i).fill('WrongPassword123!');
    await page.getByRole('button', { name: /sign in to salesflow/i }).click();

    await expect(page.getByRole('alert')).toContainText(/invalid email or password/i);
  });

  test('logs in, keeps tokens out of localStorage, restores session via httpOnly cookie on reload, and logs out cleanly', async ({
    page,
  }) => {
    await loginAs(page, TEST_ACCOUNTS.companyAdmin);

    // Verify no JWT tokens are exposed in localStorage
    const storageCheck = await page.evaluate(() => ({
      access: localStorage.getItem('salesflow_access_token'),
      refresh: localStorage.getItem('salesflow_refresh_token'),
      authFlag: localStorage.getItem('salesflow_authenticated'),
    }));
    expect(storageCheck.access).toBeNull();
    expect(storageCheck.refresh).toBeNull();
    expect(storageCheck.authFlag).toBe('1');

    // Reload page -> restores session via HTTP-only refresh cookie
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText(/sales overview & performance/i)).toBeVisible();

    // Logout wipes session flag and redirects to /login
    await logoutFromSidebar(page);
    const afterLogoutFlag = await page.evaluate(() => localStorage.getItem('salesflow_authenticated'));
    expect(afterLogoutFlag).toBeNull();

    // Protected route redirects back to /login
    await page.goto('/leads');
    await expect(page).toHaveURL(/\/login/);
  });

  test('enforces role-based route protection for Sales Executive', async ({ page }) => {
    await loginAs(page, TEST_ACCOUNTS.salesExecutive);

    await expect(page.getByText('Team Management')).not.toBeVisible();
    await expect(page.getByText('Audit Compliance')).not.toBeVisible();
    await expect(page.getByText('Organization Settings')).not.toBeVisible();

    // Direct URL navigation to admin-only route redirects to /dashboard
    await page.goto('/audit-logs');
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test('synchronizes logout across tabs', async ({ context, page }) => {
    await loginAs(page, TEST_ACCOUNTS.companyAdmin);
    const secondTab = await context.newPage();
    await secondTab.goto('/leads');
    await expect(secondTab.getByRole('heading', { name: /leads & prospects/i })).toBeVisible();

    await logoutFromSidebar(page);
    await expect(secondTab).toHaveURL(/\/login/, { timeout: 10_000 });
    await secondTab.close();
  });
});
