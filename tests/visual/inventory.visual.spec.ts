import { expect, test } from '../../src/fixtures';

const TOLERANCE = { maxDiffPixelRatio: 0.01 };

test.describe('inventory visual @visual', () => {
  test.beforeEach(async ({ page, inventoryPage }) => {
    await page.goto('/inventory.html');
    await expect(inventoryPage.items.first()).toBeVisible();
  });

  test('primary header', async ({ page, headerMenu }) => {
    await expect(page.locator('[data-test="primary-header"]')).toHaveScreenshot(
      'inventory-header.png',
      { ...TOLERANCE, mask: [headerMenu.cartBadge] },
    );
  });

  test('sort toolbar', async ({ page, headerMenu }) => {
    await expect(page.locator('[data-test="secondary-header"]')).toHaveScreenshot(
      'inventory-toolbar.png',
      { ...TOLERANCE, mask: [headerMenu.cartBadge] },
    );
  });

  test('first product card', async ({ inventoryPage }) => {
    const card = inventoryPage.items.first();
    await expect(card).toHaveScreenshot('inventory-product-card.png', {
      ...TOLERANCE,
      mask: [card.locator('[data-test="inventory-item-price"]')],
    });
  });
});
