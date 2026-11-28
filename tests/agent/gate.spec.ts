import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { evaluateDraft, gateReport } from '../../agent/gate';

const GOOD_LOGIN = `import { expect, test } from '@playwright/test';

test('standard user lands on the inventory after login', async ({ page }) => {
  await page.goto('/');
  await page.getByPlaceholder('Username').fill('standard_user');
  await page.getByPlaceholder('Password').fill('secret_sauce');
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveURL(/inventory\\.html/);
  await expect(page.getByTestId('title')).toHaveText('Products');
});
`;

const GOOD_CART = `import { expect, test } from '@playwright/test';

test('adding an item updates the cart badge', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('username').fill('standard_user');
  await page.getByTestId('password').fill('secret_sauce');
  await page.getByRole('button', { name: 'Login' }).click();
  await page.getByRole('button', { name: 'Add to cart' }).first().click();
  await expect(page.getByTestId('shopping-cart-badge')).toHaveText('1');
  await expect(page.getByTestId('inventory-item')).toHaveCount(6);
});
`;

const BAD_WAIT = `import { expect, test } from '@playwright/test';

test('login with a fixed wait', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Login' }).click();
  await page.waitForTimeout(2000);
  await expect(page).toHaveURL(/inventory/);
});
`;

const BAD_XPATH = `import { expect, test } from '@playwright/test';

test('login through xpath', async ({ page }) => {
  await page.goto('/');
  await page.locator('//input[@id="user-name"]').fill('standard_user');
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveURL(/inventory/);
});
`;

const BAD_VISIBILITY_ONLY = `import { expect, test } from '@playwright/test';

test('login page renders', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Login' })).toBeVisible();
  await expect(page.getByPlaceholder('Username')).toBeVisible();
});
`;

const BAD_NO_AWAIT_EXPECT = `import { expect, test } from '@playwright/test';

test('title is read without a web-first assertion', async ({ page }) => {
  await page.goto('/');
  const title = await page.title();
  expect(title).toBe('Swag Labs');
});
`;

const BAD_UNAWAITED_LOCATOR = `import { expect, test } from '@playwright/test';

test('forgot to await a locator assertion', async ({ page }) => {
  await page.goto('/');
  expect(page.getByRole('button', { name: 'Login' })).toHaveText('Login');
});
`;

let workDir = '';

const writeDraft = (name: string, body: string): string => {
  const file = path.join(workDir, name);
  fs.writeFileSync(file, body, 'utf8');
  return file;
};

test.describe('acceptance gate', () => {
  test.beforeAll(() => {
    workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-spec-'));
  });

  test.afterAll(() => {
    fs.rmSync(workDir, { recursive: true, force: true });
  });

  test('@regression accepts a role-locator draft with URL and text assertions', () => {
    const result = evaluateDraft(writeDraft('good-login.spec.ts', GOOD_LOGIN));

    expect(result.reasons).toEqual([]);
    expect(result.passed).toBe(true);
  });

  test('@regression accepts a test-id draft with text and count assertions', () => {
    const result = evaluateDraft(writeDraft('good-cart.spec.ts', GOOD_CART));

    expect(result.reasons).toEqual([]);
    expect(result.passed).toBe(true);
  });

  test('@regression rejects waitForTimeout as a fixed wait', () => {
    const result = evaluateDraft(writeDraft('bad-wait.spec.ts', BAD_WAIT));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('waitForTimeout');
  });

  test('@regression rejects an XPath locator', () => {
    const result = evaluateDraft(writeDraft('bad-xpath.spec.ts', BAD_XPATH));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('XPath');
  });

  test('@regression rejects a draft that only checks visibility', () => {
    const result = evaluateDraft(writeDraft('bad-visibility.spec.ts', BAD_VISIBILITY_ONLY));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('visibility');
  });

  test('@regression rejects a draft with no await expect assertion', () => {
    const result = evaluateDraft(writeDraft('bad-no-await.spec.ts', BAD_NO_AWAIT_EXPECT));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('await expect(');
  });

  test('@regression rejects a non-awaited web-first assertion on a locator', () => {
    const result = evaluateDraft(writeDraft('bad-unawaited.spec.ts', BAD_UNAWAITED_LOCATOR));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('non-awaited');
  });

  test('@regression rejects a missing file instead of passing it', () => {
    const result = evaluateDraft(path.join(workDir, 'does-not-exist.spec.ts'));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('unreadable');
  });

  test('@regression gateReport tallies passed and rejected drafts', () => {
    const files = [
      writeDraft('r-good.spec.ts', GOOD_LOGIN),
      writeDraft('r-bad.spec.ts', BAD_WAIT),
      writeDraft('r-bad2.spec.ts', BAD_XPATH),
    ];

    const report = gateReport(files);

    expect(report.total).toBe(3);
    expect(report.passed).toBe(1);
    expect(report.rejected).toBe(2);
    expect(report.passedFiles).toEqual([files[0]]);
    expect(report.rejectedFiles).toEqual([files[1], files[2]]);
  });
});
