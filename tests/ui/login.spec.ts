import { saucedemo } from '../../src/config/env';
import { expect, test } from '../../src/fixtures';

test.use({ storageState: { cookies: [], origins: [] } });

interface Credentials {
  title: string;
  tag: '@smoke' | '@regression';
  username: string;
  password: string;
}

interface RejectedLogin extends Credentials {
  error: string;
}

const { standard_user: standard, locked_out_user: locked } = saucedemo.users;

const accepted: Credentials[] = [
  {
    title: 'valid standard_user lands on inventory',
    tag: '@smoke',
    username: standard.username,
    password: standard.password,
  },
];

const rejected: RejectedLogin[] = [
  {
    title: 'locked_out_user is rejected',
    tag: '@smoke',
    username: locked.username,
    password: locked.password,
    error: 'Sorry, this user has been locked out.',
  },
  {
    title: 'wrong password is rejected',
    tag: '@regression',
    username: standard.username,
    password: 'wrong_password',
    error: 'Username and password do not match any user in this service',
  },
  {
    title: 'empty username is rejected',
    tag: '@regression',
    username: '',
    password: standard.password,
    error: 'Username is required',
  },
  {
    title: 'empty password is rejected',
    tag: '@regression',
    username: standard.username,
    password: '',
    error: 'Password is required',
  },
];

for (const row of accepted) {
  test(`login: ${row.title} ${row.tag}`, async ({ page, loginPage }) => {
    await loginPage.goto();
    await loginPage.login(row.username, row.password);

    await expect(page).toHaveURL(/inventory\.html/);
    await expect(loginPage.loginButton).toBeHidden();
  });
}

for (const row of rejected) {
  test(`login: ${row.title} ${row.tag}`, async ({ page, loginPage }) => {
    await loginPage.goto();
    await loginPage.login(row.username, row.password);

    await expect(loginPage.errorMessage).toContainText(row.error);
    await expect(page).not.toHaveURL(/inventory\.html/);
    await expect(loginPage.loginButton).toBeVisible();
  });
}
