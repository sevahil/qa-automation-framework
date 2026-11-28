import type { Locator, Page } from '@playwright/test';

export class HeaderMenu {
  readonly openMenu: Locator;
  readonly logoutLink: Locator;
  readonly allItemsLink: Locator;
  readonly closeMenu: Locator;
  readonly cartLink: Locator;
  readonly cartBadge: Locator;

  constructor(private readonly page: Page) {
    this.openMenu = page.getByRole('button', { name: 'Open Menu' });
    this.logoutLink = page.locator('[data-test="logout-sidebar-link"]');
    this.allItemsLink = page.locator('[data-test="inventory-sidebar-link"]');
    this.closeMenu = page.locator('#react-burger-cross-btn');
    this.cartLink = page.locator('[data-test="shopping-cart-link"]');
    this.cartBadge = page.locator('[data-test="shopping-cart-badge"]');
  }

  async open(): Promise<void> {
    await this.openMenu.click();
  }

  async logout(): Promise<void> {
    await this.open();
    await this.logoutLink.click();
  }

  async goToCart(): Promise<void> {
    await this.cartLink.click();
    await this.page.waitForURL(/cart\.html/);
  }

  async cartCount(): Promise<number> {
    if (!(await this.cartBadge.isVisible())) {
      return 0;
    }
    const text = (await this.cartBadge.textContent()) ?? '0';
    return Number.parseInt(text, 10);
  }
}
