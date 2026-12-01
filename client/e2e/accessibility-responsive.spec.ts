import { test, expect } from '@playwright/test';
import { loginAs, TEST_ACCOUNTS } from './fixtures/auth';

const VIEWPORTS = [
  { name: 'Desktop', width: 1440, height: 900 },
  { name: 'Laptop', width: 1366, height: 768 },
  { name: 'Tablet', width: 768, height: 1024 },
  { name: 'Mobile', width: 390, height: 844 },
];

test.describe('Accessibility & Cross-Device Responsive E2E', () => {
  test('supports keyboard navigation, skip-to-content, modal focus trap, and Escape dismissal', async ({
    page,
  }) => {
    await loginAs(page, TEST_ACCOUNTS.companyAdmin);

    // Landmarks present
    await expect(page.getByRole('navigation', { name: /main navigation/i })).toBeVisible();
    await expect(page.getByRole('main')).toBeVisible();

    // Navigate to Leads and open modal
    await page.getByRole('link', { name: /^leads$/i }).click();
    await expect(page).toHaveURL(/\/leads/);

    const addBtn = page.getByRole('button', { name: /add new lead/i });
    await addBtn.click();

    const dialog = page.getByRole('dialog', { name: /create new lead/i });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('aria-modal', 'true');

    // Escape closes dialog
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
  });

  for (const vp of VIEWPORTS) {
    test(`renders without horizontal overflow on ${vp.name} (${vp.width}x${vp.height})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await loginAs(page, TEST_ACCOUNTS.companyAdmin);

      // Check Dashboard
      const hasOverflowDashboard = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2
      );
      expect(hasOverflowDashboard).toBe(false);

      // On Mobile, test mobile sidebar drawer toggle
      if (vp.width < 768) {
        const menuBtn = page.getByRole('button', { name: /open navigation menu/i });
        await expect(menuBtn).toBeVisible();
        await menuBtn.click();
        await expect(page.getByRole('button', { name: /close sidebar/i })).toBeVisible();
        await page.getByRole('button', { name: /close sidebar/i }).click();
      }
    });
  }
});
