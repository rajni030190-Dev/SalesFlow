import { Page, expect } from '@playwright/test';

export const TEST_ACCOUNTS = {
  companyAdmin: {
    email: process.env.E2E_ADMIN_EMAIL || 'admin@apexsolutions.com',
    password: process.env.E2E_ADMIN_PASSWORD || 'SalesFlow2026!',
  },
  salesManager: {
    email: process.env.E2E_MANAGER_EMAIL || 'manager@apexsolutions.com',
    password: process.env.E2E_MANAGER_PASSWORD || 'SalesFlow2026!',
  },
  salesExecutive: {
    email: process.env.E2E_EXEC_EMAIL || 'alex.reed@apexsolutions.com',
    password: process.env.E2E_EXEC_PASSWORD || 'SalesFlow2026!',
  },
  superAdmin: {
    email: process.env.E2E_SUPER_EMAIL || 'superadmin@salesflow.com',
    password: process.env.E2E_SUPER_PASSWORD || 'SalesFlow2026!',
  },
};

export function uniqueId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export async function loginAs(
  page: Page,
  account: { email: string; password: string } = TEST_ACCOUNTS.companyAdmin
) {
  await page.goto('/login');
  await page.getByLabel(/email address/i).fill(account.email);
  await page.getByLabel(/^password/i).fill(account.password);
  await page.getByRole('button', { name: /sign in to salesflow/i }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
  await expect(page.getByText(/sales overview & performance/i)).toBeVisible();
}

export async function logoutFromSidebar(page: Page) {
  await page.getByRole('button', { name: /sign out/i }).click();
  await expect(page).toHaveURL(/\/login/, { timeout: 10_000 });
}
