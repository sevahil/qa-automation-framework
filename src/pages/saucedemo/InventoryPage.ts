import type { Locator, Page } from '@playwright/test';
import { parsePrice } from '../../utils/money';

export class InventoryPage {
  readonly items: Locator;
  readonly itemName: Locator;
  readonly itemPrice: Locator;
  readonly sortSelect: Locator;

  constructor(private readonly page: Page) {
    this.items = page.locator('[data-test="inventory-item"]');
    this.itemName = page.locator('[data-test="inventory-item-name"]');
    this.itemPrice = page.locator('[data-test="inventory-item-price"]');
    this.sortSelect = page.locator('[data-test="product-sort-container"]');
  }

  private itemByName(name: string): Locator {
    return this.items.filter({ has: this.itemName.getByText(name, { exact: true }) });
  }

  async addToCartByName(name: string): Promise<void> {
    await this.itemByName(name).getByRole('button', { name: 'Add to cart' }).click();
  }

  async removeByName(name: string): Promise<void> {
    await this.itemByName(name).getByRole('button', { name: 'Remove' }).click();
  }

  async sortBy(label: string): Promise<void> {
    await this.sortSelect.selectOption({ label });
  }

  async productNames(): Promise<string[]> {
    return this.itemName.allTextContents();
  }

  async productPrices(): Promise<number[]> {
    const texts = await this.itemPrice.allTextContents();
    return texts.map(parsePrice);
  }

  async isAt(): Promise<boolean> {
    return this.page.url().includes('inventory.html');
  }
}
