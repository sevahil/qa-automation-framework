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

const BAD_SETTIMEOUT = `import { expect, test } from '@playwright/test';

test('login with a raw setTimeout', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Login' }).click();
  await new Promise((resolve) => setTimeout(resolve, 2000));
  await expect(page).toHaveURL(/inventory/);
});
`;

const BAD_SLEEP = `import { expect, test } from '@playwright/test';

test('login with a bare sleep call', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Login' }).click();
  sleep(2000);
  await expect(page).toHaveURL(/inventory/);
});
`;

const BAD_XPATH_ENGINE = `import { expect, test } from '@playwright/test';

test('login through an xpath= selector engine string', async ({ page }) => {
  await page.goto('/');
  await page.locator('xpath=//input[@id="user-name"]').fill('standard_user');
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveURL(/inventory/);
});
`;

const BAD_TEXT_LOCATOR = `import { expect, test } from '@playwright/test';

test('login through a raw text= locator', async ({ page }) => {
  await page.goto('/');
  await page.locator('text=Login').click();
  await expect(page).toHaveURL(/inventory/);
});
`;

const BAD_NTH_CHILD = `import { expect, test } from '@playwright/test';

test('reads the second product via nth-child CSS', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.inventory_item:nth-child(2)')).toHaveText('Sauce Labs Bike Light');
});
`;

const BAD_NTH_METHOD = `import { expect, test } from '@playwright/test';

test('reads the second product via .nth() on a raw CSS locator', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.inventory_item').nth(1)).toHaveText('Sauce Labs Bike Light');
});
`;

const BAD_NTH_SELECTOR_ENGINE = `import { expect, test } from '@playwright/test';

test('reads the second product via the nth= selector engine', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.inventory_item >> nth=1')).toHaveText('Sauce Labs Bike Light');
});
`;

const BAD_NO_TEST_CASE = `import { expect } from '@playwright/test';

export const helper = (): number => 1 + 1;
`;

const BAD_TEST_ONLY = `import { expect, test } from '@playwright/test';

test.only('login happy path', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/inventory/);
});
`;

const BAD_TEST_SKIP = `import { expect, test } from '@playwright/test';

test.skip('login happy path', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/inventory/);
});
`;

const BAD_TEST_FIXME = `import { expect, test } from '@playwright/test';

test.fixme('login happy path', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/inventory/);
});
`;

const BAD_THEN_POLLING = `import { expect, test } from '@playwright/test';

test('polls the title with .then() instead of a web-first assertion', async ({ page }) => {
  await page.goto('/');
  await page.title().then((title) => expect(title).toBe('Swag Labs'));
});
`;

const NO_ASSERTIONS_AT_ALL = `import { test } from '@playwright/test';

test('clicks around without ever asserting anything', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Login' }).click();
});
`;

const BAD_TAUTOLOGY = `import { expect, test } from '@playwright/test';

test('only asserts on literals', async ({ page }) => {
  await page.goto('/');
  await expect(true).toBe(true);
  expect('a').toEqual('a');
});
`;

const BAD_STATE_PROBE_TOBE = `import { expect, test } from '@playwright/test';

test('wraps a state probe in toBe instead of a real web-first matcher', async ({ page }) => {
  await page.goto('/');
  const loginButton = page.getByRole('button', { name: 'Login' });
  await expect(await loginButton.isVisible()).toBe(true);
});
`;

const GOOD_SOFT_AND_MODIFIERS = `import { expect, test } from '@playwright/test';

test('uses expect.soft and a resolves modifier alongside a normal assertion', async ({ page }) => {
  await page.goto('/');
  await expect.soft(page.getByRole('button', { name: 'Login' })).toBeVisible();
  await expect(Promise.resolve('Swag Labs')).resolves.toBe('Swag Labs');
  await expect(page.getByTestId('title')).toHaveText('Products');
});
`;

const COMMENT_ONLY_MENTIONS_ONLY = `import { expect, test } from '@playwright/test';

// don't use test.only or test.skip here, it would hide regressions
test('login happy path', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/inventory/);
  await expect(page.getByTestId('title')).toHaveText('Products');
});
`;

const BLOCK_COMMENT_MENTIONS_ONLY = `import { expect, test } from '@playwright/test';

/* legacy note: this used to call test.only and test.skip with a "quoted"
   reminder, both removed before merging */
test('login happy path', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/inventory/);
  await expect(page.getByTestId('title')).toHaveText('Products');
});
`;

const GOOD_DOUBLE_AND_BACKTICK_TITLES = `import { expect, test } from '@playwright/test';

test("title uses double quotes with an escaped \\" and a 'single' quote inside", async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/inventory/);
  await expect(page.getByTestId('title')).toHaveText('Products');
});

test(\`title uses backticks with a 'single' and a "double" quote inside\`, async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/inventory/);
  await expect(page.getByTestId('title')).toHaveText('Products');
});
`;

const TRICKY_ASSERTION_SUBJECT_SINGLE_QUOTE = `import { expect, test } from '@playwright/test';

test('assertion subject has nested parens and an escaped single quote', async ({ page }) => {
  await page.goto('/');
  await expect(buildLabel('has a (paren) and a \\'scaped single quote')).toBe('expected label');
});
`;

const TRICKY_ASSERTION_SUBJECT_DOUBLE_QUOTE = `import { expect, test } from '@playwright/test';

test('assertion subject has nested parens and an escaped double quote', async ({ page }) => {
  await page.goto('/');
  await expect(buildLabel("has a (paren) and a \\"scaped double quote")).toBe('expected label');
});
`;

const TRICKY_ASSERTION_SUBJECT_BACKTICK = `import { expect, test } from '@playwright/test';

test('assertion subject has nested parens inside a backtick template', async ({ page }) => {
  await page.goto('/');
  await expect(buildLabel(\`has a (paren) and \${suffix}\`)).toBe('expected label');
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

  test('@regression rejects a non-awaited web-first assertion on a locator, naming its matcher', () => {
    const result = evaluateDraft(writeDraft('bad-unawaited.spec.ts', BAD_UNAWAITED_LOCATOR));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('non-awaited');
    expect(result.reasons.join(' | ')).toContain('toHaveText');
  });

  test('@regression rejects a raw setTimeout as a fixed wait', () => {
    const result = evaluateDraft(writeDraft('bad-settimeout.spec.ts', BAD_SETTIMEOUT));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('setTimeout(');
  });

  test('@regression rejects a bare sleep( call as a fixed wait', () => {
    const result = evaluateDraft(writeDraft('bad-sleep.spec.ts', BAD_SLEEP));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('sleep(');
  });

  test('@regression rejects an xpath= selector engine string', () => {
    const result = evaluateDraft(writeDraft('bad-xpath-engine.spec.ts', BAD_XPATH_ENGINE));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('xpath=');
  });

  test('@regression rejects a raw text= locator', () => {
    const result = evaluateDraft(writeDraft('bad-text-locator.spec.ts', BAD_TEXT_LOCATOR));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('text=');
  });

  test('@regression rejects an nth-child CSS selector', () => {
    const result = evaluateDraft(writeDraft('bad-nth-child.spec.ts', BAD_NTH_CHILD));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('nth-based CSS selector');
  });

  test('@regression rejects .nth() chained on a raw CSS locator', () => {
    const result = evaluateDraft(writeDraft('bad-nth-method.spec.ts', BAD_NTH_METHOD));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('.nth( on a raw CSS locator');
  });

  test('@regression rejects an nth= selector engine string', () => {
    const result = evaluateDraft(writeDraft('bad-nth-engine.spec.ts', BAD_NTH_SELECTOR_ENGINE));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('nth= selector engine');
  });

  test('@regression rejects a draft that declares no test(...) at all', () => {
    const result = evaluateDraft(writeDraft('bad-no-test.spec.ts', BAD_NO_TEST_CASE));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('no test case');
  });

  test('@regression rejects test.only as focused', () => {
    const result = evaluateDraft(writeDraft('bad-test-only.spec.ts', BAD_TEST_ONLY));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('focused or skipped');
  });

  test('@regression rejects test.skip as skipped', () => {
    const result = evaluateDraft(writeDraft('bad-test-skip.spec.ts', BAD_TEST_SKIP));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('focused or skipped');
  });

  test('@regression rejects test.fixme as skipped', () => {
    const result = evaluateDraft(writeDraft('bad-test-fixme.spec.ts', BAD_TEST_FIXME));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('focused or skipped');
  });

  test('@regression rejects a .then() polling hack', () => {
    const result = evaluateDraft(writeDraft('bad-then-polling.spec.ts', BAD_THEN_POLLING));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('polling hack');
  });

  test('@regression rejects a draft whose only assertions are on literals', () => {
    const result = evaluateDraft(writeDraft('bad-tautology.spec.ts', BAD_TAUTOLOGY));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('tautological assertions');
  });

  test('@regression rejects a draft with zero assertions without calling it tautological', () => {
    const result = evaluateDraft(writeDraft('no-assertions.spec.ts', NO_ASSERTIONS_AT_ALL));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('no web-first assertion');
    expect(result.reasons.join(' | ')).not.toContain('tautological');
  });

  test('@regression rejects a state probe wrapped in toBe instead of a web-first matcher', () => {
    const result = evaluateDraft(writeDraft('bad-state-probe.spec.ts', BAD_STATE_PROBE_TOBE));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('weak behavior check');
  });

  test('@regression accepts expect.soft and a resolves modifier alongside a real assertion', () => {
    const result = evaluateDraft(
      writeDraft('good-soft-modifiers.spec.ts', GOOD_SOFT_AND_MODIFIERS),
    );

    expect(result.reasons).toEqual([]);
    expect(result.passed).toBe(true);
  });

  test('@regression ignores "test.only"/"test.skip" mentioned only inside a comment', () => {
    const result = evaluateDraft(
      writeDraft('comment-mentions-only.spec.ts', COMMENT_ONLY_MENTIONS_ONLY),
    );

    expect(result.reasons).toEqual([]);
    expect(result.passed).toBe(true);
  });

  test('@regression ignores "test.only"/"test.skip" mentioned only inside a block comment', () => {
    const result = evaluateDraft(
      writeDraft('block-comment-mentions-only.spec.ts', BLOCK_COMMENT_MENTIONS_ONLY),
    );

    expect(result.reasons).toEqual([]);
    expect(result.passed).toBe(true);
  });

  test('@regression accepts double-quoted and backtick test titles with embedded quotes', () => {
    const result = evaluateDraft(
      writeDraft('good-double-backtick-titles.spec.ts', GOOD_DOUBLE_AND_BACKTICK_TITLES),
    );

    expect(result.reasons).toEqual([]);
    expect(result.passed).toBe(true);
  });

  test('@regression correctly balances an assertion subject with nested parens and an escaped single quote', () => {
    const result = evaluateDraft(
      writeDraft('tricky-subject-single.spec.ts', TRICKY_ASSERTION_SUBJECT_SINGLE_QUOTE),
    );

    expect(result.reasons).toEqual([]);
    expect(result.passed).toBe(true);
  });

  test('@regression correctly balances an assertion subject with nested parens and an escaped double quote', () => {
    const result = evaluateDraft(
      writeDraft('tricky-subject-double.spec.ts', TRICKY_ASSERTION_SUBJECT_DOUBLE_QUOTE),
    );

    expect(result.reasons).toEqual([]);
    expect(result.passed).toBe(true);
  });

  test('@regression correctly balances an assertion subject with nested parens inside a backtick template', () => {
    const result = evaluateDraft(
      writeDraft('tricky-subject-backtick.spec.ts', TRICKY_ASSERTION_SUBJECT_BACKTICK),
    );

    expect(result.reasons).toEqual([]);
    expect(result.passed).toBe(true);
  });

  test('@regression rejects an empty draft file', () => {
    const result = evaluateDraft(writeDraft('empty.spec.ts', '   \n  '));

    expect(result.passed).toBe(false);
    expect(result.reasons.join(' | ')).toContain('empty draft');
  });

  test('@regression gateReport on an empty file list reports all-zero tallies', () => {
    const report = gateReport([]);

    expect(report.total).toBe(0);
    expect(report.passed).toBe(0);
    expect(report.rejected).toBe(0);
    expect(report.passedFiles).toEqual([]);
    expect(report.rejectedFiles).toEqual([]);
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
