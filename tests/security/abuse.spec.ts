import type { Page } from '@playwright/test';
import { booker, saucedemo } from '../../src/config/env';
import { assertAllowedHost } from '../../src/config/security-allowlist';
import { buildBooking } from '../../src/data/booking.factory';
import { expect, test } from '../../src/fixtures';

const CART_KEY = 'cart-contents';
const BAD_AUTH_ATTEMPTS = 8;
const BAD_LOGIN_ATTEMPTS = 6;
const WRONG_PASSWORD_ERROR = 'Username and password do not match any user in this service';

const finding = (description: string): void => {
  test.info().annotations.push({ type: 'finding', description });
};

const tamperCart = async (page: Page, contents: readonly number[]): Promise<void> => {
  await page.goto('/inventory.html');
  await page.evaluate(
    ([key, value]) => window.localStorage.setItem(key as string, value as string),
    [CART_KEY, JSON.stringify(contents)],
  );
  await page.reload();
};

test.describe('Sauce Demo cart tampering', () => {
  test.beforeEach(() => {
    assertAllowedHost(saucedemo.baseURL);
  });

  test('@security FINDING: cart contents are client-controlled and accept duplicates the UI cannot create', async ({
    page,
    headerMenu,
    cartPage,
  }) => {
    await tamperCart(page, [0, 0]);

    await expect(headerMenu.cartBadge).toHaveText('2');
    await headerMenu.goToCart();
    await expect(cartPage.items).toHaveCount(2);
    expect(await cartPage.itemNames()).toEqual(['Sauce Labs Bike Light', 'Sauce Labs Bike Light']);
    finding(
      'Cart state lives in localStorage "cart-contents" and is trusted as-is: the same item can be injected twice, which the Add to cart control never allows',
    );
  });

  test('@security FINDING: out-of-range cart indices inflate the badge with no matching item', async ({
    page,
    headerMenu,
    cartPage,
  }) => {
    await tamperCart(page, [99]);

    await expect(headerMenu.cartBadge).toHaveText('1');
    await headerMenu.goToCart();
    await expect(cartPage.items).toHaveCount(0);
    finding(
      'Cart indices are not validated against the catalogue: an out-of-range value yields a cart badge of 1 and an empty cart',
    );
  });

  /* eslint-disable playwright/no-skipped-test, playwright/expect-expect */
  test('@security coupon or discount code reuse', () => {
    test.skip(true, 'Not applicable: Sauce Demo has no coupon or discount feature');
  });

  test('@security access to another user cart', () => {
    test.skip(
      true,
      'Not applicable: the cart is per-browser localStorage with no server-side cart or user-addressable cart resource',
    );
  });
  /* eslint-enable playwright/no-skipped-test, playwright/expect-expect */
});

test.describe('Sauce Demo login abuse', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(() => {
    assertAllowedHost(saucedemo.baseURL);
  });

  test('@security FINDING: repeated wrong-password login attempts are never throttled or locked out', async ({
    page,
    loginPage,
    inventoryPage,
  }) => {
    const { username, password } = saucedemo.users.standard_user;
    await loginPage.goto();

    for (let attempt = 0; attempt < BAD_LOGIN_ATTEMPTS; attempt += 1) {
      await loginPage.login(username, `wrong-${attempt}`);
      await expect(loginPage.errorMessage).toContainText(WRONG_PASSWORD_ERROR);
    }

    await loginPage.login(username, password);

    await expect(page).toHaveURL(/inventory\.html$/);
    await expect(inventoryPage.items.first()).toBeVisible();
    finding(
      `${BAD_LOGIN_ATTEMPTS} consecutive wrong-password login attempts for "${username}" were all answered with the identical error and a correct password immediately succeeded afterwards: no lockout, throttling or CAPTCHA on the Sauce Demo login form`,
    );
  });
});

test.describe('Restful Booker abuse cases', () => {
  test.beforeEach(() => {
    assertAllowedHost(booker.baseURL);
  });

  test('@security FINDING: repeated DELETE of the same booking returns 405 instead of 404', async ({
    bookingClient,
    bookingCleanup,
    authToken,
  }) => {
    const { id } = await bookingClient.create(buildBooking());
    bookingCleanup.register(id);

    const first = await bookingClient.remove(id, authToken);
    const second = await bookingClient.remove(id, authToken);

    expect(first.status()).toBe(201);
    expect(second.status()).toBe(405);
    finding(
      'Deleting an already-deleted booking returns 405 Method Not Allowed rather than 404, an inconsistent and misleading contract',
    );
  });

  test('@security FINDING: /auth has no lockout or rate limit after repeated bad credentials', async ({
    bookingClient,
  }) => {
    const statuses: number[] = [];
    for (let attempt = 0; attempt < BAD_AUTH_ATTEMPTS; attempt += 1) {
      const response = await bookingClient.authRaw(booker.auth.username, `wrong-${attempt}`);
      statuses.push(response.status());
      expect(await response.json()).toEqual({ reason: 'Bad credentials' });
    }

    expect(statuses).toEqual(Array<number>(BAD_AUTH_ATTEMPTS).fill(200));
    expect(await bookingClient.auth()).toEqual(expect.any(String));
    finding(
      `${BAD_AUTH_ATTEMPTS} consecutive failed /auth attempts were all answered normally and the account still authenticates afterwards: no lockout, throttling or 429`,
    );
  });

  test('@security FINDING: a negative client-supplied total price is stored', async ({
    bookingClient,
    bookingCleanup,
  }) => {
    const { id, body } = await bookingClient.create(buildBooking({ totalprice: -500 }));
    bookingCleanup.register(id);

    expect(body.booking.totalprice).toBe(-500);
    const stored = (await (await bookingClient.get(id)).json()) as { totalprice: number };
    expect(stored.totalprice).toBe(-500);
    finding(
      'The server trusts client-supplied pricing: a booking with totalprice -500 is accepted and persisted (price tampering)',
    );
  });
});
