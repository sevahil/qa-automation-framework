import { saucedemo } from '../../src/config/env';
import { expect, test } from '../../src/fixtures';
import * as money from '../../src/utils/money';

const [first, second] = saucedemo.products;
if (!first || !second) {
  throw new Error('Sauce Demo config must define at least two products');
}

const buyer = { first: 'Ada', last: 'Lovelace', zip: '10115' };

test.beforeEach(async ({ page, inventoryPage }) => {
  await page.goto('/inventory.html');
  await expect(inventoryPage.items.first()).toBeVisible();
});

test.describe('checkout', () => {
  test('happy path totals match catalog and order completes @smoke', async ({
    inventoryPage,
    headerMenu,
    cartPage,
    checkoutInfoPage,
    checkoutOverviewPage,
    checkoutCompletePage,
  }) => {
    await inventoryPage.addToCartByName(first.name);
    await inventoryPage.addToCartByName(second.name);
    await expect(headerMenu.cartBadge).toHaveText('2');
    await headerMenu.goToCart();
    await cartPage.checkout();

    await checkoutInfoPage.firstName.fill(buyer.first);
    await checkoutInfoPage.lastName.fill(buyer.last);
    await checkoutInfoPage.postalCode.fill(buyer.zip);
    await checkoutInfoPage.continue();

    await expect(checkoutOverviewPage.items).toHaveCount(2);
    await expect(checkoutOverviewPage.itemName).toHaveText([first.name, second.name]);

    const prices = await checkoutOverviewPage.itemPrices();
    expect(prices).toEqual([first.price, second.price]);

    const expectedSubtotal = money.sumPrices([first.price, second.price]);
    expect(await checkoutOverviewPage.subtotal()).toBe(expectedSubtotal);
    expect(expectedSubtotal).toBe(money.sumPrices(prices));

    const expectedTax = money.tax(expectedSubtotal, saucedemo.taxRate);
    expect(await checkoutOverviewPage.taxAmount()).toBe(expectedTax);
    expect(await checkoutOverviewPage.total()).toBe(money.total(expectedSubtotal, expectedTax));

    await checkoutOverviewPage.finish();
    await expect(checkoutCompletePage.header).toHaveText('Thank you for your order!');
    await expect(headerMenu.cartBadge).toBeHidden();
  });

  test('information form validates each required field in order @regression', async ({
    inventoryPage,
    headerMenu,
    cartPage,
    checkoutInfoPage,
    page,
  }) => {
    await inventoryPage.addToCartByName(first.name);
    await headerMenu.goToCart();
    await cartPage.checkout();

    await checkoutInfoPage.lastName.fill(buyer.last);
    await checkoutInfoPage.postalCode.fill(buyer.zip);
    await checkoutInfoPage.continue();
    await expect(checkoutInfoPage.errorMessage).toHaveText('Error: First Name is required');

    await checkoutInfoPage.firstName.fill(buyer.first);
    await checkoutInfoPage.lastName.fill('');
    await checkoutInfoPage.continue();
    await expect(checkoutInfoPage.errorMessage).toHaveText('Error: Last Name is required');

    await checkoutInfoPage.lastName.fill(buyer.last);
    await checkoutInfoPage.postalCode.fill('');
    await checkoutInfoPage.continue();
    await expect(checkoutInfoPage.errorMessage).toHaveText('Error: Postal Code is required');

    await expect(page).toHaveURL(/checkout-step-one\.html/);
  });
});
