import type { Locator, Page } from '@playwright/test';

export class CartPage {
  readonly items: Locator;
  readonly itemName: Locator;
  readonly itemPrice: Locator;
  readonly checkoutButton: Locator;
  readonly continueShopping: Locator;

  constructor(private readonly page: Page) {
    this.items = page.locator('[data-test="inventory-item"]');
    this.itemName = page.locator('[data-test="inventory-item-name"]');
    this.itemPrice = page.locator('[data-test="inventory-item-price"]');
    this.checkoutButton = page.locator('[data-test="checkout"]');
    this.continueShopping = page.locator('[data-test="continue-shopping"]');
  }

  async itemNames(): Promise<string[]> {
    return this.itemName.allTextContents();
  }

  async itemCount(): Promise<number> {
    return this.items.count();
  }

  async removeByName(name: string): Promise<void> {
    await this.items
      .filter({ has: this.itemName.getByText(name, { exact: true }) })
      .getByRole('button', { name: 'Remove' })
      .click();
  }

  async checkout(): Promise<void> {
    await this.checkoutButton.click();
    await this.page.waitForURL(/checkout-step-one\.html/);
  }
}
