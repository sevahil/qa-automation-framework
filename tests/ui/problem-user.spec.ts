import { saucedemo } from '../../src/config/env';
import { expect, test } from '../../src/fixtures';

test.use({ storageState: { cookies: [], origins: [] } });

test.describe('problem_user known defects @regression', () => {
  test('every product shows the same placeholder image', async ({
    page,
    loginPage,
    inventoryPage,
  }) => {
    const { username, password } = saucedemo.users.problem_user;
    await loginPage.goto();
    await loginPage.login(username, password);
    await expect(page).toHaveURL(/inventory\.html/);
    await expect(inventoryPage.items.first()).toBeVisible();

    const images = inventoryPage.items.locator('img.inventory_item_img');
    await expect(images).toHaveCount(saucedemo.products.length);

    const sources = await images.evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute('src') ?? ''),
    );
    expect(new Set(sources).size).toBe(1);
    expect(sources[0]).toContain('sl-404');

    test.info().annotations.push({
      type: 'finding',
      description:
        'problem_user: all inventory product images resolve to the same sl-404 placeholder instead of per-product images',
    });
  });
});
