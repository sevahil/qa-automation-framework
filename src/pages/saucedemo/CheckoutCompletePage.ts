import type { Locator, Page } from '@playwright/test';

export class CheckoutCompletePage {
  readonly header: Locator;
  readonly backHomeButton: Locator;

  constructor(page: Page) {
    this.header = page.locator('[data-test="complete-header"]');
    this.backHomeButton = page.locator('[data-test="back-to-products"]');
  }

  async headerText(): Promise<string> {
    return (await this.header.textContent()) ?? '';
  }

  async backHome(): Promise<void> {
    await this.backHomeButton.click();
  }
}
