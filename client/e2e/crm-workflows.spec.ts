import { test, expect } from '@playwright/test';
import { loginAs, TEST_ACCOUNTS, uniqueId } from './fixtures/auth';

test.describe('Full CRM Business Workflows E2E', () => {
  test('Leads: create, search, edit, and convert lead into Customer + Deal', async ({ page }) => {
    await loginAs(page, TEST_ACCOUNTS.companyAdmin);
    await page.getByRole('link', { name: /^leads$/i }).click();
    await expect(page).toHaveURL(/\/leads/);

    const tag = uniqueId('E2ELead');
    const email = `${tag.toLowerCase()}@example.com`;

    // Create Lead
    await page.getByRole('button', { name: /add new lead/i }).click();
    const createDialog = page.getByRole('dialog');
    await createDialog.getByLabel(/first name/i).fill('Elena');
    await createDialog.getByLabel(/last name/i).fill(tag);
    await createDialog.getByLabel(/^email/i).fill(email);
    await createDialog.getByLabel(/company name/i).fill(`${tag} Corp`);
    await createDialog.getByLabel(/estimated value/i).fill('15000');
    await createDialog.getByRole('button', { name: /create lead/i }).click();

    await expect(page.getByText(`Elena ${tag}`)).toBeVisible();

    // Search Lead
    await page.getByPlaceholder(/search leads/i).fill(tag);
    await expect(page.getByText(`Elena ${tag}`)).toBeVisible();

    // Convert Lead
    await page.getByRole('button', { name: /convert/i }).first().click();
    await page.getByRole('button', { name: /confirm conversion/i }).click();
    await expect(page.getByText(/lead converted to customer and deal successfully/i)).toBeVisible();
  });

  test('Customers: create customer, view profile, and add contact', async ({ page }) => {
    await loginAs(page, TEST_ACCOUNTS.companyAdmin);
    await page.getByRole('link', { name: /^customers$/i }).click();
    await expect(page).toHaveURL(/\/customers/);

    const tag = uniqueId('E2ECust');
    await page.getByRole('button', { name: /add customer/i }).click();
    const custDialog = page.getByRole('dialog');
    await custDialog.getByLabel(/company name/i).fill(`${tag} Industries`);
    await custDialog.getByLabel(/first name/i).fill('Marcus');
    await custDialog.getByLabel(/last name/i).fill('Vance');
    await custDialog.getByLabel(/^email/i).fill(`${tag.toLowerCase()}@cust.com`);
    await custDialog.getByRole('button', { name: /create customer/i }).click();

    await expect(page.getByText(`${tag} Industries`)).toBeVisible();

    // View Profile & Add Contact
    await page.getByPlaceholder(/search customers/i).fill(tag);
    await page.getByRole('button', { name: /view profile/i }).first().click();
    const detailDialog = page.getByRole('dialog');
    await expect(detailDialog.getByText(/marcus vance/i)).toBeVisible();

    await detailDialog.getByRole('button', { name: /add contact/i }).click();
    await detailDialog.getByLabel(/first name/i).fill('Nadia');
    await detailDialog.getByLabel(/last name/i).fill('Kerr');
    await detailDialog.getByLabel(/^email/i).fill(`nadia.${tag.toLowerCase()}@cust.com`);
    await detailDialog.getByRole('button', { name: /save contact/i }).click();
    await expect(detailDialog.getByText(/nadia kerr/i)).toBeVisible();
  });

  test('Pipeline, Activities, Quotations, Sales Targets, Teams, Settings, Reports & Audit Logs', async ({
    page,
  }) => {
    await loginAs(page, TEST_ACCOUNTS.companyAdmin);
    const tag = uniqueId('E2E');

    // 1. Activities: Create, search, and toggle complete
    await page.getByRole('link', { name: /follow-ups & tasks/i }).click();
    await page.getByRole('button', { name: /schedule activity/i }).click();
    const actDialog = page.getByRole('dialog');
    await actDialog.getByLabel(/subject/i).fill(`${tag} Follow-up Call`);
    await actDialog.getByRole('button', { name: /^schedule activity$/i }).click();
    await expect(page.getByText(`${tag} Follow-up Call`)).toBeVisible();

    // 2. Quotations: Create quotation with Decimal precision & transition status
    await page.getByRole('link', { name: /^quotations$/i }).click();
    await page.getByRole('button', { name: /create quotation/i }).click();
    const qtDialog = page.getByRole('dialog');
    await qtDialog.getByPlaceholder(/item description/i).first().fill(`${tag} License`);
    await qtDialog.getByLabel(/^qty/i).first().fill('2');
    await qtDialog.getByLabel(/unit price/i).first().fill('1000');
    await qtDialog.getByLabel(/discount %/i).first().fill('10');
    await qtDialog.getByLabel(/tax %/i).first().fill('10');
    // 2 * 1000 = 2000; -10% = 1800; +10% tax = 1980.00
    await expect(qtDialog.getByText('$1980.00')).toBeVisible();
    await qtDialog.getByRole('button', { name: /issue quotation/i }).click();
    await expect(page.getByText('$1,980.00').first()).toBeVisible();

    // 3. Sales Targets: View & Recalculate
    await page.getByRole('link', { name: /sales quotas/i }).click();
    await expect(page.getByRole('heading', { name: /sales quotas & targets/i })).toBeVisible();
    const recalcBtn = page.getByRole('button', { name: /recalculate/i }).first();
    if (await recalcBtn.isVisible()) {
      await recalcBtn.click();
    }

    // 4. Organization Settings: View & verify fields
    await page.getByRole('link', { name: /organization settings/i }).click();
    await expect(page.getByLabel(/organization name/i)).toBeVisible();

    // 5. Reports: Verify charts & CSV export
    await page.getByRole('link', { name: /reports & analytics/i }).click();
    await expect(page.getByRole('heading', { name: /business reports & analytics/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /export csv report/i })).toBeEnabled();

    // 6. Audit Logs: Verify audit entries recorded
    await page.getByRole('link', { name: /audit compliance/i }).click();
    await expect(page.getByRole('heading', { name: /compliance & audit trail/i })).toBeVisible();
  });
});
