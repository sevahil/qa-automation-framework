import { saucedemo } from '../../src/config/env';
import { expect, test } from '../../src/fixtures';

test.describe('logout', () => {
  test.beforeEach(async ({ page, inventoryPage }) => {
    await page.goto('/inventory.html');
    await expect(inventoryPage.items.first()).toBeVisible();
  });

  test('menu logout returns to the login page @smoke', async ({ page, headerMenu, loginPage }) => {
    await headerMenu.logout();
    await expect(loginPage.loginButton).toBeVisible();
    await expect(page).toHaveURL(`${saucedemo.baseURL}/`);
  });

  test('inventory is blocked after logout @regression', async ({ page, headerMenu, loginPage }) => {
    await headerMenu.logout();
    await expect(loginPage.loginButton).toBeVisible();

    await page.goto('/inventory.html');
    await expect(page).not.toHaveURL(/inventory\.html$/);
    await expect(loginPage.errorMessage).toContainText(
      "You can only access '/inventory.html' when you are logged in.",
    );
  });
});
