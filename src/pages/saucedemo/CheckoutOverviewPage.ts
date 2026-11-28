import type { Locator, Page } from '@playwright/test';
import { parsePrice } from '../../utils/money';

export class CheckoutOverviewPage {
  readonly items: Locator;
  readonly itemName: Locator;
  readonly itemPrice: Locator;
  readonly subtotalLabel: Locator;
  readonly taxLabel: Locator;
  readonly totalLabel: Locator;
  readonly finishButton: Locator;

  constructor(page: Page) {
    this.items = page.locator('[data-test="inventory-item"]');
    this.itemName = page.locator('[data-test="inventory-item-name"]');
    this.itemPrice = page.locator('[data-test="inventory-item-price"]');
    this.subtotalLabel = page.locator('[data-test="subtotal-label"]');
    this.taxLabel = page.locator('[data-test="tax-label"]');
    this.totalLabel = page.locator('[data-test="total-label"]');
    this.finishButton = page.locator('[data-test="finish"]');
  }

  async itemPrices(): Promise<number[]> {
    const texts = await this.itemPrice.allTextContents();
    return texts.map(parsePrice);
  }

  async subtotal(): Promise<number> {
    return parsePrice((await this.subtotalLabel.textContent()) ?? '');
  }

  async taxAmount(): Promise<number> {
    return parsePrice((await this.taxLabel.textContent()) ?? '');
  }

  async total(): Promise<number> {
    return parsePrice((await this.totalLabel.textContent()) ?? '');
  }

  async finish(): Promise<void> {
    await this.finishButton.click();
  }
}
