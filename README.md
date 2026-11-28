# QA Automation Framework

[![PR smoke](https://github.com/sevahil/qa-automation-framework/actions/workflows/pr.yml/badge.svg)](https://github.com/sevahil/qa-automation-framework/actions/workflows/pr.yml)
[![Nightly regression](https://github.com/sevahil/qa-automation-framework/actions/workflows/nightly.yml/badge.svg)](https://github.com/sevahil/qa-automation-framework/actions/workflows/nightly.yml)
![Playwright](https://img.shields.io/badge/Playwright-1.65-2EAD33)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6)
![License](https://img.shields.io/badge/license-MIT-blue)

A layered Playwright and TypeScript test framework that covers UI, API, security, accessibility and visual checks on two public demo applications, with a governed agent layer for AI-assisted test drafting. It is built to show how to structure automation so it stays fast, deterministic and honest about what it proves.

The badges resolve once the repository is on GitHub under `sevahil/qa-automation-framework` and the workflows have run. A private repository shows them only to signed-in collaborators.

## What this demonstrates

- A clear separation of concerns: typed config, fixtures, page objects, API client, tests.
- Test design discipline: few browser tests, many fast API and request-level tests, isolated data, login once, no fixed waits.
- Security testing with an honesty convention: tests that prove a control works are separate from tests that reproduce a defect, and every defect is annotated and listed.
- A CI setup that gives a quick pull request signal and a deeper sharded nightly across three browsers.
- An agent layer where generated tests are drafts that must pass a hard gate and three green repeats, then a human review.

## Architecture

```mermaid
flowchart TD
  CFG["src/config<br/>env.ts, apps/*, security-allowlist.ts<br/>zod validated, frozen"] --> FIX["src/fixtures<br/>base + api merged"]
  CFG --> PW["playwright.config.ts<br/>projects, retries, reporters"]
  PAGES["src/pages + src/components<br/>Sauce Demo page objects"] --> FIX
  API["src/api + src/data<br/>Booking client, zod models, factory"] --> FIX
  FIX --> T_UI["tests/ui"]
  FIX --> T_API["tests/api"]
  FIX --> T_SEC["tests/security"]
  FIX --> T_A11Y["tests/accessibility"]
  FIX --> T_VIS["tests/visual"]
  SETUP["tests/auth.setup.ts<br/>login once, storageState"] --> T_UI
  PW --> SETUP
  CFG -->|assertAllowedHost| T_SEC
  CFG -->|assertAllowedHost| AGENT["agent/<br/>auto.ts, gate.ts, runtime.ts"]
  AGENT --> T_GATE["tests/agent<br/>gate unit tests"]
```

See [docs/architecture.md](docs/architecture.md) for how each layer is wired and for the CI topology.

## Tech stack

- Playwright Test 1.65 (browsers: Chromium, Firefox, WebKit, plus a Pixel 5 emulation project)
- TypeScript in strict mode (`noUncheckedIndexedAccess`, `noImplicitOverride`)
- zod 4 for config validation and API response schemas
- axe-core (`@axe-core/playwright`) for accessibility scanning
- ESLint 10 flat config with `typescript-eslint` and `eslint-plugin-playwright`, Prettier
- GitHub Actions for CI, GitHub Pages for the merged nightly report
- Node 20 or newer

## Run it in three commands

```bash
./kur.sh                # npm ci + Playwright browsers + dependency check (or: npm ci && npx playwright install)
npm run verify          # lint + typecheck + smoke tests
npm test                # the full suite
```

Useful scripts: `npm run test:smoke`, `test:ui`, `test:api`, `test:security`, `test:a11y`, `test:visual`, `test:regression`, `npm run report` (open the HTML report), `npm run test:visual:update` (regenerate visual baselines on Linux), `npm run auto` (agent pipeline).

Configuration is by environment variable, see `.env.example`. Base URLs default to the public demo sites.

## Test layers and real counts

Counts are the number of distinct tests in the repository, from `npx playwright test --list`.

| Layer                | Tests | Where                 | Tag                     | Notes                                                                                        |
| -------------------- | ----- | --------------------- | ----------------------- | -------------------------------------------------------------------------------------------- |
| UI (Sauce Demo)      | 16    | `tests/ui`            | `@smoke`, `@regression` | Login (data-driven), sort, cart, checkout totals, logout, `problem_user`. Run on 4 projects. |
| API (Restful Booker) | 23    | `tests/api`           | `@smoke`, `@regression` | Auth, CRUD, negative behaviour, response schema validation.                                  |
| Security and abuse   | 26    | `tests/security`      | `@security`             | 9 positive controls, 15 finding tests, 2 skipped as not applicable with a stated reason.     |
| Accessibility        | 5     | `tests/accessibility` | `@a11y`                 | axe-core, WCAG 2 A and AA tags, fails on serious and critical violations, 5 page states.     |
| Visual               | 3     | `tests/visual`        | `@visual`               | Masked component snapshots, Chromium on Linux baselines only.                                |
| Agent gate           | 9     | `tests/agent`         | none                    | Unit tests of the gate rules (pure functions).                                               |
| Setup                | 1     | `tests/auth.setup.ts` | none                    | Logs in once and saves `storageState`.                                                       |
| Total distinct tests | 83    |                       |                         | 13 are `@smoke`, 38 are `@regression` (Chromium and API projects).                           |

Because the UI tests also run on Firefox, WebKit and the mobile emulation, `npx playwright test --list` reports 131 test executions across the six projects (setup 1, chromium 50, firefox 16, webkit 16, mobile 16, api 32).

### Measured results

Measured locally on the Chromium, API and setup projects against the live demo sites:

| Run                                                    | Result                                                                  | Wall time |
| ------------------------------------------------------ | ----------------------------------------------------------------------- | --------- |
| `--project=setup --project=chromium --project=api`     | 81 passed, 2 skipped (the two not-applicable abuse cases), 0 failed     | 9.1 s     |
| Same projects with `--repeat-each=3`                   | 241 passed, 6 skipped, 0 failed (setup runs once, the rest three times) | 24.6 s    |
| `--project=setup --project=mobile` (Pixel 5 emulation) | 17 passed                                                               | 3.7 s     |

Firefox and WebKit were not run locally: Playwright's browser install does not support this development host, so those two projects execute in CI on Ubuntu. Treat the cross-browser claim as CI-verified, not locally verified, until the first nightly run is green. Times depend on the network and on the shared demo hosts.

## Security testing and findings

The two targets are public sites built for practice. The security suite reproduces known weaknesses and checks that the controls that do exist work. See [docs/findings.md](docs/findings.md) for the full register of 24 documented findings (8 on Sauce Demo, 16 on Restful Booker).

How to read the results:

- A positive security test asserts the secure behaviour and fails if it breaks. `PUT` without a token must return 403.
- A finding test reproduces a defect. Its title starts with `FINDING:` or states the defect, it asserts the observed insecure behaviour, and it attaches a `finding` annotation. Green means the vulnerability was reproduced, not that the system is secure. If the vendor fixes it, the test fails and the finding is retired.

A host allow-list (`src/config/security-allowlist.ts`) is enforced in every security spec and in the agent pipeline, so the suite refuses to run against anything that is not explicitly listed. All findings were reproduced against authorized public demo targets only.

## CI

| Workflow      | Trigger                         | What it does                                                                                                                                                                                                                                          |
| ------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pr.yml`      | push and pull request to `main` | Install, lint, typecheck, `@smoke` on Chromium and API, report and JUnit artifacts.                                                                                                                                                                   |
| `nightly.yml` | daily at 02:17 UTC, or manual   | Matrix of Chromium, Firefox and WebKit, two shards each. Firefox and WebKit run `@regression` and `@security`. Chromium also runs `@a11y`, `@visual` and the API project. Blob reports are merged into one HTML report and published to GitHub Pages. |
| `manual.yml`  | `workflow_dispatch`             | Run a chosen tag (`@smoke`, `@regression`, `@security`, `@a11y`, `@visual`) in a chosen environment.                                                                                                                                                  |

CI uses `retries: 2`, `forbidOnly`, traces and video on first retry, and uploads reports even when tests fail.

Live nightly report: `https://sevahil.github.io/qa-automation-framework/` (available after GitHub Pages is enabled in the repository settings with source set to GitHub Actions, and after the first nightly run completes). This link is a placeholder until then.

## Agent layer

`npm run auto -- --url <target> --goal "<goal>"` runs validate, explore and plan, generate, run, heal, gate, report. The gate (`agent/gate.ts`) rejects drafts with fixed waits, brittle locators, missing web-first assertions, or no assertion on real behaviour, and a draft is kept only if it is also green three times in a row. Everything lands in a gitignored `agent/generated/` folder and is never auto-committed. It is a governed workflow scaffold, not an autonomous merge bot: a human must review assertions before a draft moves into `tests/`. Details in [agent/README-agents.md](agent/README-agents.md).

## Documentation

- [docs/test-strategy.md](docs/test-strategy.md): risks per application, what is automated first, what stays manual, the findings convention.
- [docs/architecture.md](docs/architecture.md): layer diagram, wiring, storageState, allow-list, agent layer, CI topology.
- [docs/new-application-guide.md](docs/new-application-guide.md): step by step to point the framework at a different web application.
- [docs/flaky-policy.md](docs/flaky-policy.md): measuring, classifying, quarantining and fixing flaky tests.
- [docs/findings.md](docs/findings.md): the consolidated findings register.

## Design decisions and trade-offs

- **Few browser tests, many request-level tests.** Browser tests are slow and flaky, so anything checkable over HTTP is checked there. Cost: UI behaviour that depends on rendering still needs a browser test.
- **Login once with storageState.** One setup project authenticates and every UI project reuses it. Specs that need a logged-out state opt out explicitly. Cost: a broken login fails the setup project and blocks the UI projects, which is the intent but makes the failure noisy.
- **Isolated data per test with guaranteed cleanup.** Each API test creates a unique booking and removes it in a `finally` path. Because the API is shared and public, tests assert relative facts and never absolute counts. Cost: extra requests per test and a dependency on the public host's availability.
- **Worker-scoped auth token.** One `/auth` call per worker rather than per test.
- **Two kinds of security test.** Findings are asserted as observed behaviour, never skipped or hidden, and carry annotations. Cost: a finding test going red is good news (the vendor fixed it), which is unusual and is documented.
- **Fail-fast typed config.** zod validates configuration at import time and the result is frozen, so a bad environment stops the run with a precise message. Cost: a bad value breaks every run, not only the affected app.
- **Determinism over speed.** No `slowMo`, fixed viewport, retries only in CI, `fullyParallel`. Cost: occasional CI retries are visible in the report on purpose.
- **Agent output is a draft.** The gate proves hygiene and stability, not that an assertion is meaningful, so human review is mandatory.

## Known limitations

- Automated accessibility scanning covers only part of accessibility. axe-core finds a subset of WCAG issues; keyboard navigation, focus order, screen-reader behaviour and many contrast and content issues still need manual testing. A green `@a11y` run does not mean the pages are accessible.
- Visual baselines exist for Chromium on Linux only. Snapshots are platform-bound; the visual project is pinned to Chromium and regenerated with `npm run test:visual:update`.
- Both targets are public demo applications that other people use at the same time. The suite is written to tolerate shared state, but a host outage or slow cold start can still fail a run. The findings describe demo sites, not production systems.
- Sauce Demo has no public API, so there is no true API-to-UI data preparation. Combined scenarios seed browser state (cookie and local storage) instead.
- Firefox and WebKit run in CI only; they could not be executed on the development machine (see measured results).
- Agent auto-generation needs an external AI CLI (`AGENT_AI_CLI`) and Playwright's test agent definitions (`npx playwright init-agents`). Without them the pipeline generates nothing and says so.
- GitHub Pages must be enabled in the repository settings before the nightly deploy step can publish the report.
- Sauce Demo and Restful Booker credentials are the ones the sites publish themselves and are kept in typed config. A real target would take its credentials from the environment (see the new application guide).
- The `ENV` variable (`local` or `ci`) is validated and exported but does not currently switch any targets.

## Credits and base project

This framework is built on top of [marcoveraz/playwright-typescript-framework](https://github.com/marcoveraz/playwright-typescript-framework), licensed under the MIT License, Copyright (c) 2026 marcoveraz. It is not original work from scratch. The original license text is kept in [LICENSE](LICENSE) and the attribution in [NOTICE](NOTICE).

**Taken from the base project (kept or adapted):**

- The layered `src/config` environment pattern
- The custom fixture layering pattern (base, pages, auth)
- The Sauce Demo page objects: Login, Inventory, HeaderMenu, ShoppingCart, Checkout information, overview and complete
- Data models
- Utility helpers (`getUniqueRandomNumbers`, `extractNumber`)
- The visual-snapshot idea
- The GitHub Actions skeleton

**Patched (defects or non-determinism found in the base and fixed here):**

- The `prod` environment pointed at the stage configuration; corrected to a proper production config.
- Playwright config: `retries: 1` always, now CI only (`2` in CI, `0` locally); removed `slowMo: 800`; removed `viewport: null` with `--start-maximized` (non-deterministic), now a fixed viewport; a single hard-coded API base URL replaced by per-project base URLs from config; added projects (setup, chromium, firefox, webkit, api, mobile), `fullyParallel`, `forbidOnly`, tag selection and video on retry only.
- Removed `console.log` calls from page objects.
- Retargeted the API layer from a placeholder service to Restful Booker with typed models.
- Hard-coded credentials in config replaced by validated, fail-fast configuration with base URLs overridable by environment variable (the demo sites' published credentials remain in typed config).
- The base logged in through the UI on every test; replaced by a one-time `auth.setup.ts` with `storageState`.

**Added by this project (not in the base):**

- Environment validation module (zod)
- Security suite and business-logic and abuse suite, with the findings convention and register
- Accessibility suite (axe-core)
- Security host allow-list guard
- Agent layer with a static acceptance gate and three-green-repeat check, plus its unit tests
- Documentation: test strategy, architecture, new-application guide, flaky policy, findings register
- Three CI workflows (PR smoke, sharded nightly, manual dispatch) and GitHub Pages publishing of the merged report
- Restful Booker client, zod response schemas, data factory with cleanup registry and worker-scoped auth fixtures

## For a CV or LinkedIn (real numbers only)

> Designed and built a layered Playwright and TypeScript (strict) test automation framework covering UI, API, security, accessibility and visual testing: 83 distinct automated tests, 131 test executions across Chromium, Firefox, WebKit, Pixel 5 emulation and an API project. Full Chromium and API run: 81 passed, 2 intentionally skipped, 0 failed in about 9 seconds locally; stable across `--repeat-each=3` (241 passed, 0 failed). Documented 24 reproducible defects and weaknesses on two authorized public demo targets with a findings register that separates reproduced vulnerabilities from verified controls. Implemented a host allow-list guard, storageState-based authentication, zod-validated configuration and API schemas, a governed agent pipeline with an acceptance gate, and GitHub Actions CI with a PR smoke job and a sharded three-browser nightly that publishes a merged report. Extended an MIT-licensed open-source base project (credited), fixing its non-deterministic configuration.

## License

MIT. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
