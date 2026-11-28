import { test as base, expect } from '@playwright/test';
import { HeaderMenu } from '../components/saucedemo/HeaderMenu';
import { CartPage } from '../pages/saucedemo/CartPage';
import { CheckoutCompletePage } from '../pages/saucedemo/CheckoutCompletePage';
import { CheckoutInfoPage } from '../pages/saucedemo/CheckoutInfoPage';
import { CheckoutOverviewPage } from '../pages/saucedemo/CheckoutOverviewPage';
import { InventoryPage } from '../pages/saucedemo/InventoryPage';
import { LoginPage } from '../pages/saucedemo/LoginPage';

interface PageFixtures {
  loginPage: LoginPage;
  inventoryPage: InventoryPage;
  cartPage: CartPage;
  checkoutInfoPage: CheckoutInfoPage;
  checkoutOverviewPage: CheckoutOverviewPage;
  checkoutCompletePage: CheckoutCompletePage;
  headerMenu: HeaderMenu;
}

export const test = base.extend<PageFixtures>({
  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },
  inventoryPage: async ({ page }, use) => {
    await use(new InventoryPage(page));
  },
  cartPage: async ({ page }, use) => {
    await use(new CartPage(page));
  },
  checkoutInfoPage: async ({ page }, use) => {
    await use(new CheckoutInfoPage(page));
  },
  checkoutOverviewPage: async ({ page }, use) => {
    await use(new CheckoutOverviewPage(page));
  },
  checkoutCompletePage: async ({ page }, use) => {
    await use(new CheckoutCompletePage(page));
  },
  headerMenu: async ({ page }, use) => {
    await use(new HeaderMenu(page));
  },
});

export { expect };
