import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { expect, test as setup } from '@playwright/test';
import { saucedemo } from '../src/config/env';
import { STORAGE_STATE } from '../src/constants';
import { LoginPage } from '../src/pages/saucedemo/LoginPage';

setup('authenticate', async ({ page }) => {
  const { username, password } = saucedemo.users.standard_user;
  const loginPage = new LoginPage(page);

  await loginPage.goto();
  await loginPage.login(username, password);
  await expect(page).toHaveURL(/inventory\.html/);

  mkdirSync(dirname(STORAGE_STATE), { recursive: true });
  await page.context().storageState({ path: STORAGE_STATE });
});
