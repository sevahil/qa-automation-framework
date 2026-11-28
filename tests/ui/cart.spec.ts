import { saucedemo } from '../../src/config/env';
import { expect, test } from '../../src/fixtures';

const [first, second] = saucedemo.products;
if (!first || !second) {
  throw new Error('Sauce Demo config must define at least two products');
}

test.beforeEach(async ({ page, inventoryPage }) => {
  await page.goto('/inventory.html');
  await expect(inventoryPage.items.first()).toBeVisible();
});

test.describe('cart', () => {
  test('badge tracks adds, cart lists both items, remove drops count @smoke', async ({
    inventoryPage,
    headerMenu,
    cartPage,
  }) => {
    await inventoryPage.addToCartByName(first.name);
    await expect(headerMenu.cartBadge).toHaveText('1');
    expect(await headerMenu.cartCount()).toBe(1);

    await inventoryPage.addToCartByName(second.name);
    await expect(headerMenu.cartBadge).toHaveText('2');
    expect(await headerMenu.cartCount()).toBe(2);

    await headerMenu.goToCart();
    await expect(cartPage.items).toHaveCount(2);
    expect(await cartPage.itemNames()).toEqual(expect.arrayContaining([first.name, second.name]));

    await cartPage.removeByName(first.name);
    await expect(cartPage.items).toHaveCount(1);
    await expect(headerMenu.cartBadge).toHaveText('1');
    expect(await cartPage.itemNames()).toEqual([second.name]);
  });

  test('cart contents persist across a reload @regression', async ({
    page,
    inventoryPage,
    headerMenu,
    cartPage,
  }) => {
    await inventoryPage.addToCartByName(first.name);
    await expect(headerMenu.cartBadge).toHaveText('1');

    await page.reload();
    await expect(inventoryPage.items.first()).toBeVisible();
    await expect(headerMenu.cartBadge).toHaveText('1');

    await headerMenu.goToCart();
    await expect(cartPage.items).toHaveCount(1);
    expect(await cartPage.itemNames()).toEqual([first.name]);
  });
});
