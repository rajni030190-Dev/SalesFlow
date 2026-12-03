import { test, expect } from '@playwright/test';
import { loginAs, TEST_ACCOUNTS } from './fixtures/auth';

test.describe('Public Registration & SalesMind AI E2E', () => {
  test('renders /register from login link and validates workspace form', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('link', { name: /create a free workspace/i }).click();
    await expect(page).toHaveURL(/\/register/);
    await expect(page.getByRole('heading', { name: /create your workspace/i })).toBeVisible();

    await page.getByRole('button', { name: /create free workspace/i }).click();
    await expect(page.getByText(/company name must be at least 2 characters/i)).toBeVisible();
  });

  test('navigates to /salesmind after login and renders quota & knowledge base UI', async ({ page }) => {
    await loginAs(page, TEST_ACCOUNTS.companyAdmin);
    await page.getByRole('link', { name: /salesmind ai/i }).click();

    await expect(page).toHaveURL(/\/salesmind/);
    await expect(page.getByRole('heading', { name: /salesmind ai/i })).toBeVisible();
    await expect(page.getByText(/daily quota:/i)).toBeVisible();
    await expect(page.getByText(/workspace knowledge base/i)).toBeVisible();
  });

  test('renders /accept-invite error state cleanly for missing token', async ({ page }) => {
    await page.goto('/accept-invite');
    await expect(page.getByRole('heading', { name: /accept workspace invitation/i })).toBeVisible();
    await expect(page.getByText(/missing or invalid invitation link/i)).toBeVisible();
  });
});
