import { expect, test } from '../../src/fixtures';

const byTextAsc = (values: string[]): string[] =>
  [...values].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
const byNumberAsc = (values: number[]): number[] => [...values].sort((a, b) => a - b);

test.beforeEach(async ({ page, inventoryPage }) => {
  await page.goto('/inventory.html');
  await expect(inventoryPage.items.first()).toBeVisible();
});

test.describe('inventory sorting @regression', () => {
  test('Name (A to Z) orders names ascending', async ({ inventoryPage }) => {
    const catalog = await inventoryPage.productNames();
    expect(catalog.length).toBeGreaterThan(1);
    await inventoryPage.sortBy('Name (A to Z)');
    await expect.poll(() => inventoryPage.productNames()).toEqual(byTextAsc(catalog));
  });

  test('Name (Z to A) orders names descending', async ({ inventoryPage }) => {
    const catalog = await inventoryPage.productNames();
    expect(catalog.length).toBeGreaterThan(1);
    await inventoryPage.sortBy('Name (Z to A)');
    await expect.poll(() => inventoryPage.productNames()).toEqual(byTextAsc(catalog).reverse());
  });

  test('Price (low to high) orders prices ascending', async ({ inventoryPage }) => {
    const catalog = await inventoryPage.productPrices();
    expect(catalog.length).toBeGreaterThan(1);
    await inventoryPage.sortBy('Price (low to high)');
    await expect.poll(() => inventoryPage.productPrices()).toEqual(byNumberAsc(catalog));
  });

  test('Price (high to low) orders prices descending', async ({ inventoryPage }) => {
    const catalog = await inventoryPage.productPrices();
    expect(catalog.length).toBeGreaterThan(1);
    await inventoryPage.sortBy('Price (high to low)');
    await expect.poll(() => inventoryPage.productPrices()).toEqual(byNumberAsc(catalog).reverse());
  });
});
