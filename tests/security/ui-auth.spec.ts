import { saucedemo } from '../../src/config/env';
import { assertAllowedHost } from '../../src/config/security-allowlist';
import { expect, test } from '../../src/fixtures';

const SESSION_COOKIE = 'session-username';

const finding = (description: string): void => {
  test.info().annotations.push({ type: 'finding', description });
};

test.describe('Sauce Demo authentication security', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(() => {
    assertAllowedHost(saucedemo.baseURL);
  });

  test('@security @smoke logged-out access to a protected page is redirected with an error', async ({
    page,
    loginPage,
  }) => {
    await page.goto('/inventory.html');

    await expect(page).not.toHaveURL(/inventory\.html$/);
    await expect(loginPage.loginButton).toBeVisible();
    await expect(loginPage.errorMessage).toContainText(
      "You can only access '/inventory.html' when you are logged in.",
    );
  });

  test('@security FINDING: session is a forgeable client-side cookie granting access without login', async ({
    page,
    context,
    inventoryPage,
  }) => {
    await context.addCookies([
      {
        name: SESSION_COOKIE,
        value: saucedemo.users.standard_user.username,
        url: saucedemo.baseURL,
      },
    ]);

    await page.goto('/inventory.html');

    await expect(page).toHaveURL(/inventory\.html$/);
    await expect(inventoryPage.items.first()).toBeVisible();
    finding(
      `Authentication is a client-set cookie "${SESSION_COOKIE}" holding the bare username; forging it grants access with no password or server-issued token`,
    );
  });

  test('@security FINDING: session cookie lacks httpOnly and secure flags', async ({
    page,
    context,
    loginPage,
  }) => {
    const { username, password } = saucedemo.users.standard_user;
    await loginPage.goto();
    await loginPage.login(username, password);
    await expect(page).toHaveURL(/inventory\.html$/);

    const cookies = await context.cookies(saucedemo.baseURL);
    const session = cookies.find((cookie) => cookie.name === SESSION_COOKIE);

    expect(session).toBeDefined();
    expect(session?.value).toBe(username);
    expect(session?.httpOnly).toBe(false);
    expect(session?.secure).toBe(false);
    finding(
      `Cookie "${SESSION_COOKIE}" is set without HttpOnly and Secure: readable by page scripts and sendable over plain HTTP`,
    );
  });
});
