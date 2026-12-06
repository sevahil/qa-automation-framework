# Architecture

## Layers

```mermaid
flowchart TD
  subgraph Config["src/config"]
    ENV[".env + process env"] --> EV["env.ts: parse, zod-validate, deep-freeze"]
    APPS["apps/saucedemo.ts, apps/restful-booker.ts"] --> EV
    AL["security-allowlist.ts: assertAllowedHost()"]
  end

  subgraph Fixtures["src/fixtures"]
    BF["base.fixtures.ts: page objects"]
    AF["api.fixtures.ts: bookingClient, authToken (worker), bookingCleanup"]
    IDX["index.ts: mergeTests(base, api)"]
    BF --> IDX
    AF --> IDX
  end

  subgraph Pages["UI layer"]
    PO["src/pages/saucedemo/*"]
    CMP["src/components/saucedemo/HeaderMenu"]
  end

  subgraph Api["API layer"]
    HC["src/api/http-client.ts"]
    BC["src/api/booking.client.ts"]
    MD["src/api/models/*: zod schemas + types"]
    FACT["src/data/booking.factory.ts"]
  end

  EV --> BF
  EV --> AF
  PO --> BF
  CMP --> BF
  HC --> BC
  MD --> BC
  BC --> AF
  FACT --> AF

  subgraph Tests["tests/"]
    SETUP["auth.setup.ts"]
    UI["ui/ (@smoke @regression)"]
    API["api/"]
    SEC["security/ (@security)"]
    A11Y["accessibility/ (@a11y)"]
    VIS["visual/ (@visual)"]
    AG["agent/ (gate unit tests)"]
  end

  IDX --> UI
  IDX --> API
  IDX --> SEC
  IDX --> A11Y
  IDX --> VIS
  AL --> SEC
  SETUP -->|".auth/saucedemo.json"| UI
  SETUP --> A11Y
  SETUP --> VIS

  subgraph Agent["agent/"]
    AUTO["auto.ts: orchestrator"]
    GATE["gate.ts: static rules"]
    RT["runtime.ts: repeat-each=3 run"]
    AUTO --> GATE
    AUTO --> RT
  end
  AL --> AUTO
```

Dependencies point downward and inward: tests depend on fixtures, fixtures on page objects and clients, those on typed config. Config depends on nothing else in the project.

## How config, fixtures, pages, API and tests wire together

1. **Config.** `src/config/env.ts` loads `.env`, resolves `ENV` (`local` or `ci`), builds each application's config from `src/config/apps/*.ts`, validates it with zod (base URL must be http or https, timeouts positive integers, user records non-empty, tax rate between 0 and 1) and deep-freezes the result. A bad value fails at import time with a message naming the offending path, so a mis-set environment stops the run before any test starts. Base URLs can be overridden with `SAUCEDEMO_BASE_URL` and `BOOKER_BASE_URL`. The demo credentials are the ones the two sites publish themselves and live in the typed config.
2. **Playwright config.** `playwright.config.ts` reads the validated config for the base URL and timeouts, then defines projects: `setup`, `chromium`, `firefox`, `webkit`, `mobile` and `api`. Browser projects depend on `setup`. The `api` project has no browser, no storage state and runs `tests/api` and `tests/agent`. Security, accessibility and visual specs run under `chromium` only; the API-facing security specs use the `request` fixture and need no page, while the cookie, cart and checkout ones drive a page. Retries are 0 locally and 2 in CI, `forbidOnly` is on in CI, and trace and video are captured on first retry only.
3. **Page objects and components.** `src/pages/saucedemo/*` expose locators (`data-test` ids and roles) and intent-level actions. `HeaderMenu` is a reusable component (burger menu, cart badge) shared by pages. Pages hold no assertions about application state beyond what an action needs; assertions live in the specs.
4. **API layer.** `HttpClient` is a thin wrapper over `APIRequestContext`. `BookingClient` provides typed methods (`auth`, `ping`, `create`, `get`, `list`, `update`, `patch`, `remove`) and `*Raw` variants that return the raw response for negative tests. Zod schemas in `src/api/models` define the contract and are used for response validation.
5. **Fixtures.** `base.fixtures.ts` injects page objects. `api.fixtures.ts` provides `bookingClient`, a worker-scoped `authToken` (one `/auth` call per worker, not per test) and `bookingCleanup`, which deletes every booking registered during the test in a `finally` path. `index.ts` merges both with `mergeTests` and is the single import for specs.
6. **Tests.** Specs import `test` and `expect` from `src/fixtures`, tag their titles (`@smoke`, `@regression`, `@security`, `@a11y`, `@visual`) and use only injected objects. Tags are selected with `--grep`.

## storageState authentication

`tests/auth.setup.ts` runs once in the `setup` project: it logs in as `standard_user` through the login page, waits for the inventory URL and writes cookies and local storage to `.auth/saucedemo.json` (gitignored, created at run time). Every browser project lists `setup` as a dependency and sets `storageState` to that file, so UI tests start already authenticated without repeating the login flow.

Specs that need a logged-out browser (login, logout, `problem_user`, authentication security, accessibility of the login page) override this with `test.use({ storageState: { cookies: [], origins: [] } })` and log in themselves. The override is explicit in each spec, never implicit.

## The allow-list guard

`src/config/security-allowlist.ts` holds the set of hosts the project may test: `www.saucedemo.com`, `saucedemo.com` and `restful-booker.herokuapp.com`. It can be overridden with `SECURITY_ALLOWED_HOSTS` (comma separated). `assertAllowedHost(url)` parses the target, compares the exact hostname and throws if it is not listed. Matching is by full hostname, so `saucedemo.com.evil.example.com` is refused.

The guard is called in the `beforeEach` of every security spec and by the agent orchestrator before it explores anything. `tests/security/allowlist.spec.ts` covers accepted hosts, off-list hosts, and empty or malformed targets. The effect is that pointing the base URL at a system that is not on the list makes the security suite refuse to run against it. Adding a new application means adding its host here deliberately; see [new-application-guide.md](new-application-guide.md).

## Agent layer and acceptance gate

`npm run auto -- --url <target> --goal "<goal>"` runs a governed pipeline described in `agent/README-agents.md`: validate target against the allow-list, explore and plan, generate drafts, run, heal, gate, report.

- Generation uses Playwright's test agents (`npx playwright init-agents`) driven by an external AI CLI named in `AGENT_AI_CLI`. Without those, the pipeline prints a notice and generates nothing; it never fabricates results.
- The gate in `agent/gate.ts` is a set of pure functions. It rejects drafts with fixed waits, brittle locators (XPath, `text=`, nth-based selectors), missing or non-awaited web-first assertions, no assertion about real behaviour beyond visibility, `test.only`, `test.skip` or `test.fixme`. `tests/agent/gate.spec.ts` unit-tests these rules (9 tests, run in the `api` project).
- A draft is kept only if it passes the static gate and is green in three consecutive repeats (`--repeat-each=3`, via `agent/runtime.ts`).
- Output goes to `agent/generated/` and `agent/report.md`, both gitignored. Nothing is auto-committed or auto-merged. A human must read the assertions before moving a kept draft into `tests/`, because the gate proves hygiene and stability, not that an assertion is meaningful.

`agent/explore.ts` (`npm run explore`) is a separate, smaller script with the same allow-list check but a different purpose: a small custom orchestrator (Playwright plus two kinds of call to a local Ollama model — "what to try next" and "does this look wrong") runs an LLM-driven exploratory session against a live target. Each step the model picks from the page's real interactive elements by index rather than inventing a selector, and a candidate finding is replayed twice more from a fresh page load before being reported. Unlike the gate above, it needs a local model server and is never run in CI.

## CI topology

```mermaid
flowchart LR
  PUSH["push / pull request to main"] --> PR["pr.yml: smoke"]
  PUSH --> ZB["pr.yml: zap-baseline"]
  CRON["cron 02:17 UTC / manual"] --> NIGHT["nightly.yml"]
  DISPATCH["workflow_dispatch: tag + env"] --> MANUAL["manual.yml"]

  PR --> P1["npm ci, lint, typecheck"]
  P1 --> P2["@smoke on chromium + api"]
  P2 --> P3["report + junit artifacts + CTRF PR comment"]

  ZB --> ZB1["zaproxy/action-baseline x2 targets (passive, report-only)"]

  NIGHT --> M["matrix: chromium, firefox, webkit x shard 1/2, 2/2"]
  M --> B["blob + allure-results + ctrf per shard"]
  B --> MR["merge-reports to one HTML report, allure generate, ctrf merge"]
  MR --> PG["upload-pages-artifact (playwright-report + allure), deploy-pages"]
  NIGHT --> ZF["zap-full-scan: zaproxy/action-full-scan x2 targets (active, report-only)"]
  NIGHT --> NUC["nuclei-scan: template scan x2 targets, SARIF to code scanning (report-only)"]
  NIGHT --> K6["k6-smoke-load: booking-smoke.js against Restful Booker"]
  NIGHT --> ST["schemathesis: fuzz openapi/restful-booker.yaml (bounded, report-only)"]
  NIGHT --> MUT["mutation-testing: stryker run on agent/gate.ts (report-only)"]
  NIGHT --> LH["lighthouse: performance budget on the login page (report-only)"]
  NIGHT --> OSV["osv-scanner: dependency scan of package-lock.json, SARIF (report-only)"]

  MANUAL --> R["chosen tag on chromium + api"]
  R --> RA["report artifact"]

  DBPR["Dependabot PR's pr.yml completes"] --> DBAM["dependabot-auto-merge.yml"]
  DBAM --> DBM["squash-merge safe bumps (GH Actions always, npm minor/patch)"]
```

- `pr.yml`: on push and pull request to `main`, runs install, lint, typecheck, the smoke suite on chromium and api, and publishes a CTRF pass/fail/flaky PR comment. A parallel `zap-baseline` job runs a passive OWASP ZAP scan against both targets. The concurrency group cancels superseded runs.
- `nightly.yml`: runs daily and on demand. The `test` matrix (three browsers x two shards, plus api on chromium) uploads a blob report, Allure results and a CTRF report per shard. The `merge` job combines the blob reports into one Playwright HTML report, generates the Allure report (`allure-commandline`, needs a Java runtime via `actions/setup-java`), merges the per-shard CTRF reports (`ctrf-cli merge`) into one job-summary post, and deploys both the Playwright and Allure reports to GitHub Pages (Playwright at the root, Allure under `/allure/`). Six further jobs run in parallel, independent of the test matrix: `zap-full-scan` (active OWASP ZAP scan of both targets), `nuclei-scan` (template-based scan of both targets, non-intrusive tags excluded, SARIF uploaded to the repo's Security tab), `k6-smoke-load` (a short, read-only k6 load check of Restful Booker), `schemathesis` (bounded property-based API fuzzing against the hand-written `openapi/restful-booker.yaml`), `mutation-testing` (StrykerJS on `agent/gate.ts` via its command test runner, since there's no official Playwright Test runner plugin), `lighthouse` (performance/SEO/best-practices budget on the public login page only), and `osv-scanner` (a reusable-workflow call to `google/osv-scanner-action`, scanning this repo's own `package-lock.json`, not the live targets). All seven are report-only — `continue-on-error: true` or an equivalent non-failing input (`fail_action: false`, `thresholds.break: null`, `fail-on-vuln: false`) — because the live targets are intentionally imperfect public demo sites and the repo-scanning tools (Stryker, OSV-Scanner) are new enough that their first real numbers are being observed, not gated on yet; see [README.md](../README.md#security-testing-and-findings) for why the live-target scanners' alerts stay out of the curated findings register.
- `manual.yml`: `workflow_dispatch` with a tag and an environment input, for ad-hoc runs.
- `dependabot-auto-merge.yml`: triggered by `workflow_run` once `pr.yml` completes on a Dependabot PR (never checks out PR code). Squash-merges GitHub Actions bumps (that PR's own CI pass is the evidence its new tag works) and npm bumps whose major version is unchanged; an npm major bump is left for manual review, since a passing build doesn't prove a major rewrite is wanted.

All workflows use least-privilege `permissions`, Node 26 (the current Active LTS; `engines.node` requires >=22, Stryker's own floor), `npm ci`, a Playwright browser cache keyed by the locked Playwright version, and `if: !cancelled()` on report uploads so failures still produce artifacts. GitHub Pages must be enabled in the repository settings before the deploy step can succeed. Dependabot (`.github/dependabot.yml`) keeps the npm and github-actions dependencies current on a weekly schedule.
