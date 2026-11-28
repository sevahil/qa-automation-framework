import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { saucedemo } from '../../src/config/env';
import { expect, test } from '../../src/fixtures';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

const [first, second] = saucedemo.products;
if (!first || !second) {
  throw new Error('Sauce Demo config must define at least two products');
}

interface BlockingViolation {
  id: string;
  impact: string | null | undefined;
  nodes: number;
}

const scan = async (page: Page): Promise<BlockingViolation[]> => {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

  for (const violation of results.violations) {
    if (violation.impact !== 'serious' && violation.impact !== 'critical') {
      test.info().annotations.push({
        type: 'a11y-warning',
        description: `${violation.id} (${violation.impact ?? 'unknown'})`,
      });
    }
  }

  return results.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.length,
    }));
};

const expectNoBlocking = (blocking: BlockingViolation[]): void => {
  expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);
};

test.describe('accessibility @a11y', () => {
  test.describe('logged out', () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test('login page', async ({ page, loginPage }) => {
      await loginPage.goto();
      await expect(loginPage.loginButton).toBeVisible();
      expectNoBlocking(await scan(page));
    });
  });

  test.describe('logged in', () => {
    test.beforeEach(async ({ page, inventoryPage }) => {
      await page.goto('/inventory.html');
      await expect(inventoryPage.items.first()).toBeVisible();
    });

    test('inventory page', async ({ page }) => {
      await expect(page).toHaveURL(/inventory\.html/);
      expectNoBlocking(await scan(page));
    });

    test('cart with items', async ({ page, inventoryPage, headerMenu, cartPage }) => {
      await inventoryPage.addToCartByName(first.name);
      await inventoryPage.addToCartByName(second.name);
      await headerMenu.goToCart();
      await expect(cartPage.items).toHaveCount(2);
      expectNoBlocking(await scan(page));
    });

    test('checkout step one', async ({
      page,
      inventoryPage,
      headerMenu,
      cartPage,
      checkoutInfoPage,
    }) => {
      await inventoryPage.addToCartByName(first.name);
      await headerMenu.goToCart();
      await cartPage.checkout();
      await expect(checkoutInfoPage.continueButton).toBeVisible();
      expectNoBlocking(await scan(page));
    });

    test('checkout step two', async ({
      page,
      inventoryPage,
      headerMenu,
      cartPage,
      checkoutInfoPage: info,
      checkoutOverviewPage,
    }) => {
      await inventoryPage.addToCartByName(first.name);
      await headerMenu.goToCart();
      await cartPage.checkout();
      await info.fill('Ada', 'Lovelace', '12345');
      await info.continue();
      await expect(checkoutOverviewPage.finishButton).toBeVisible();
      expectNoBlocking(await scan(page));
    });
  });
});
