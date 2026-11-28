import { saucedemo } from '../../src/config/env';
import { assertAllowedHost } from '../../src/config/security-allowlist';
import { expect, test } from '../../src/fixtures';

const finding = (description: string): void => {
  test.info().annotations.push({ type: 'finding', description });
};

test.describe('Sauce Demo business logic enforcement', () => {
  test.beforeEach(() => {
    assertAllowedHost(saucedemo.baseURL);
  });

  test('@security FINDING: order confirmation is reachable without a cart or payment step', async ({
    page,
    checkoutCompletePage,
    headerMenu,
  }) => {
    await page.goto('/checkout-complete.html');

    await expect(checkoutCompletePage.header).toHaveText('Thank you for your order!');
    await expect(headerMenu.cartBadge).toBeHidden();
    finding(
      'GET /checkout-complete.html renders the order confirmation with an empty cart and no checkout flow: no server-side enforcement of step order',
    );
  });

  test.describe('without a session', () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test('@security checkout confirmation is not reachable when logged out', async ({
      page,
      loginPage,
    }) => {
      await page.goto('/checkout-complete.html');

      await expect(page).not.toHaveURL(/checkout-complete\.html$/);
      await expect(loginPage.errorMessage).toContainText(
        "You can only access '/checkout-complete.html' when you are logged in.",
      );
    });
  });

  test('@security FINDING: checkout overview is reachable directly, skipping customer information', async ({
    page,
    checkoutOverviewPage,
  }) => {
    await page.goto('/checkout-step-two.html');

    await expect(page).toHaveURL(/checkout-step-two\.html$/);
    await expect(checkoutOverviewPage.totalLabel).toContainText('Total:');
    await expect(checkoutOverviewPage.finishButton).toBeVisible();
    finding(
      'GET /checkout-step-two.html renders totals and the Finish button without the information step being completed',
    );
  });
});
