# Pointing the framework at a different web application

This guide takes you from a clean clone to a first passing `@smoke` test against a new web application. The example application is called `acme`, served at `https://app.example.com`. Replace the names and URLs with your own.

Only add targets you own or are explicitly authorized to test. The allow-list in step 4 exists so that the security suite refuses everything else.

## 0. Prerequisites

```bash
./kur.sh                # or: npm ci && npx playwright install
npm run verify          # lint + typecheck + smoke must be green before you change anything
```

## 1. Declare the application's config shape

Edit `src/config/types.ts`.

```ts
export type AppName = 'saucedemo' | 'restful-booker' | 'acme';

export interface AcmeConfig {
  baseURL: string;
  users: { standard: { username: string; password: string } };
  timeouts: Timeouts;
}
```

`Timeouts` is already defined in that file.

## 2. Add the per-application config

Create `src/config/apps/acme.ts`.

```ts
import type { AcmeConfig } from '../types';

export const buildAcmeConfig = (): AcmeConfig => ({
  baseURL: process.env.ACME_BASE_URL || 'https://app.example.com',
  users: {
    standard: {
      username: process.env.ACME_USERNAME ?? '',
      password: process.env.ACME_PASSWORD ?? '',
    },
  },
  timeouts: { action: 15000, navigation: 30000, expect: 10000 },
});
```

Credentials for a real application must come from the environment, never from source. Sauce Demo and Restful Booker store theirs in config only because those sites publish them on their own pages.

Add the variables to `.env.example` with empty values (`ACME_BASE_URL=`, `ACME_USERNAME=`, `ACME_PASSWORD=`) and set the real ones in your local `.env` (gitignored) or as CI secrets.

## 3. Validate and export it in env.ts

Edit `src/config/env.ts`: add a zod schema next to the existing ones, validate, freeze and export.

```ts
import { buildAcmeConfig } from './apps/acme';
import type { AcmeConfig } from './types';

const acmeSchema = z.object({
  baseURL: httpUrl,
  users: z.object({ standard: credentialSchema }),
  timeouts: timeoutsSchema,
});

export const acme: Readonly<AcmeConfig> = deepFreeze(
  validate<AcmeConfig>('acme', acmeSchema, buildAcmeConfig()),
);
```

Add `acme` to the `getConfig` overloads and its return branch. Run `npm run typecheck`. With empty credentials the schema (`min(1)`) makes the run fail at import time with a message naming the missing field, which is the intended fail-fast behaviour. Because validation runs at import time, it fails every run in the repository, Sauce Demo tests included, until the `ACME_*` variables are set.

## 4. Add the host to the security allow-list

Edit `src/config/security-allowlist.ts` and add the hostname to `defaultAllowedHosts`:

```ts
const defaultAllowedHosts = [
  'www.saucedemo.com',
  'saucedemo.com',
  'restful-booker.herokuapp.com',
  'app.example.com',
];
```

For a temporary target you can instead export `SECURITY_ALLOWED_HOSTS=app.example.com` for one shell, which replaces the default list. Matching is by exact hostname. Call `assertAllowedHost(acme.baseURL)` in the `beforeEach` of any security spec you write for the new application, as the existing security specs do.

## 5. Add page objects

Create `src/pages/acme/LoginPage.ts` and `src/pages/acme/DashboardPage.ts`. Follow the existing pattern: a class that receives `Page`, exposes `Locator` properties, and offers intent-level methods. Prefer `getByRole` and `getByTestId`; fall back to a stable test-id attribute. Do not put waits, `console.log` or assertions about application state inside page objects.

`getByTestId` reads a single attribute name, set globally in `playwright.config.ts` (`use.testIdAttribute`, currently `'data-test'` to match Sauce Demo's own markup). If Acme marks its elements with a different attribute (`data-testid`, `data-qa`, …), do not change the global value — it would break every existing Sauce Demo locator. Override it on Acme's own project instead:

```ts
{
  name: 'acme',
  use: { ...devices['Desktop Chrome'], testIdAttribute: 'data-testid' },
  testMatch: ['acme/**/*.spec.ts'],
}
```

```ts
import type { Locator, Page } from '@playwright/test';

export class AcmeLoginPage {
  readonly username: Locator;
  readonly password: Locator;
  readonly submit: Locator;

  constructor(private readonly page: Page) {
    this.username = page.getByLabel('Email');
    this.password = page.getByLabel('Password');
    this.submit = page.getByRole('button', { name: 'Sign in' });
  }

  async goto(): Promise<void> {
    await this.page.goto('/login');
  }

  async login(username: string, password: string): Promise<void> {
    await this.username.fill(username);
    await this.password.fill(password);
    await this.submit.click();
  }
}
```

## 6. Register fixtures

Create `src/fixtures/acme.fixtures.ts` exposing the page objects, then merge it in `src/fixtures/index.ts`.

```ts
import { test as base } from '@playwright/test';
import { AcmeLoginPage } from '../pages/acme/LoginPage';

export const test = base.extend<{ acmeLoginPage: AcmeLoginPage }>({
  acmeLoginPage: async ({ page }, use) => {
    await use(new AcmeLoginPage(page));
  },
});
```

```ts
import { test as acmeTest } from './acme.fixtures';
export const test = mergeTests(baseTest, apiTest, acmeTest);
```

## 7. Add a Playwright project for the new base URL

The existing browser projects point at Sauce Demo. A second web application needs its own project so it has its own `baseURL` and, if needed, its own storage state. Edit `playwright.config.ts`:

```ts
import { acme } from './src/config/env';

{
  name: 'acme',
  use: { ...devices['Desktop Chrome'], baseURL: acme.baseURL },
  testMatch: ['acme/**/*.spec.ts'],
},
```

If the application needs a logged-in session, add a second setup file (`tests/acme.setup.ts`) that logs in once, writes `.auth/acme.json`, and list it in a `setup-acme` project that `acme` depends on, exactly as `setup` and `tests/auth.setup.ts` do for Sauce Demo. The existing projects use path-scoped `testMatch`, so `tests/acme/**` is picked up only by the `acme` project.

## 8. Write the first smoke test

Create `tests/acme/login.spec.ts`:

```ts
import { acme } from '../../src/config/env';
import { expect, test } from '../../src/fixtures';

test.describe('acme login', () => {
  test('@smoke valid user reaches the dashboard', async ({ page, acmeLoginPage }) => {
    await acmeLoginPage.goto();
    await acmeLoginPage.login(acme.users.standard.username, acme.users.standard.password);
    await expect(page).toHaveURL(/dashboard/);
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  });
});
```

Rules the review checks for: a role or test-id locator, a web-first assertion on a real outcome (URL and heading), no fixed waits, no dependence on another test.

## 9. Run it

```bash
npx playwright test --project=acme --grep @smoke
npm run verify                        # must stay green
npx playwright test --project=acme --repeat-each=3   # prove it is not flaky before merging
```

Update the `test:smoke` script and `pr.yml` to include `--project=acme` once the test is stable, and follow [flaky-policy.md](flaky-policy.md) if it is not.

## Optional: API tests for the new application

Mirror `src/api`: a typed `HttpClient` consumer in `src/api/acme.client.ts`, zod schemas in `src/api/models`, a factory in `src/data` that creates unique data and a cleanup registry that removes it in a `finally` path, and fixtures in `src/fixtures`. Put specs in `tests/api` so the `api` project picks them up.

## Optional: scanning and fuzzing for the new application

The ZAP, k6 and Schemathesis jobs in `.github/workflows/pr.yml` and `nightly.yml` are currently hardcoded to the two existing targets, not driven by the allow-list, so they do not automatically cover `acme`. To extend them: add `target: 'https://app.example.com'` steps to the `zap-baseline` and `zap-full-scan` jobs; point a new k6 script at Acme's own read-only endpoints (never one that mutates shared data without cleanup); and write `openapi/acme.yaml` (or use Acme's own published spec, if it has one) for a new `schemathesis` step. All three should stay report-only (`fail_action: false` / `continue-on-error: true`) unless you are confident Acme's behaviour is stable enough to gate CI on it.

## Checklist

- [ ] Target is authorized for testing, and its host is on the allow-list
- [ ] Credentials come from environment variables, not source
- [ ] `npm run lint`, `npm run typecheck` and the new smoke test are green
- [ ] The smoke test passes three times in a row
- [ ] No real employer or customer data is in the repository, the fixtures or the screenshots
