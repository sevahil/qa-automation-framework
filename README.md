# QA Automation Framework

[![PR smoke](https://github.com/sevahil/qa-automation-framework/actions/workflows/pr.yml/badge.svg)](https://github.com/sevahil/qa-automation-framework/actions/workflows/pr.yml)
[![Nightly regression](https://github.com/sevahil/qa-automation-framework/actions/workflows/nightly.yml/badge.svg)](https://github.com/sevahil/qa-automation-framework/actions/workflows/nightly.yml)
![Playwright](https://img.shields.io/badge/Playwright-1.65-2EAD33)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6)
![License](https://img.shields.io/badge/license-MIT-blue)

A layered Playwright and TypeScript test framework that covers UI, API, security, accessibility and visual checks on two public demo applications, with a governed agent layer for AI-assisted test drafting. It is built to show how to structure automation so it stays fast, deterministic and honest about what it proves.

The badges are live on `github.com/sevahil/qa-automation-framework`; as a private repository they render only for signed-in collaborators.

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
- GitHub Actions for CI, GitHub Pages for the merged nightly report and the Allure report
- Allure (`allure-playwright`) for a client-facing HTML report, CTRF (`playwright-ctrf-json-reporter` + `ctrf-io/github-test-reporter`) for a PR-level pass/fail/flaky summary
- OWASP ZAP (baseline on every PR, full active scan nightly) and nuclei (template-based scan, nightly) as two complementary automated DAST layers alongside the hand-written security findings
- k6 for a smoke-level load test against the API, Schemathesis for property-based API fuzzing against a hand-written OpenAPI spec
- StrykerJS for mutation testing of `agent/gate.ts`, Lighthouse CI for a performance/SEO/best-practices budget on the login page, OSV-Scanner for a supply-chain dependency scan — all nightly, all report-only
- Node 22 or newer (CI runs Node 26, the current Active LTS)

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
| API (Restful Booker) | 25    | `tests/api`           | `@smoke`, `@regression` | Auth, CRUD, negative behaviour, response schema validation, concurrent-request races.        |
| Security and abuse   | 27    | `tests/security`      | `@security`             | 9 positive controls, 16 finding tests, 2 skipped as not applicable with a stated reason.     |
| Accessibility        | 5     | `tests/accessibility` | `@a11y`                 | axe-core, WCAG 2 A and AA tags, fails on serious and critical violations, 5 page states.     |
| Visual               | 3     | `tests/visual`        | `@visual`               | Masked component snapshots, Chromium on Linux baselines only.                                |
| Agent gate           | 33    | `tests/agent`         | none                    | Unit tests of the gate rules (pure functions) - also the Stryker mutation target.            |
| Setup                | 1     | `tests/auth.setup.ts` | none                    | Logs in once and saves `storageState`.                                                       |
| Total distinct tests | 110   |                       |                         | 13 are `@smoke`, 64 are `@regression` (Chromium and API projects).                           |

Because the UI tests also run on Firefox, WebKit and the mobile emulation, `npx playwright test --list` reports 158 test executions across the six projects (setup 1, chromium 51, firefox 16, webkit 16, mobile 16, api 58).

### Measured results

Measured locally on the Chromium, API and setup projects against the live demo sites:

| Run                                                    | Result                                                                  | Wall time |
| ------------------------------------------------------ | ----------------------------------------------------------------------- | --------- |
| `--project=setup --project=chromium --project=api`     | 108 passed, 2 skipped (the two not-applicable abuse cases), 0 failed    | 11.1 s    |
| Same projects with `--repeat-each=3`                   | 322 passed, 6 skipped, 0 failed (setup runs once, the rest three times) | 30.6 s    |
| `--project=setup --project=mobile` (Pixel 5 emulation) | 17 passed                                                               | 3.7 s     |

Firefox and WebKit were not run locally: Playwright's browser install does not support this development host, so those two projects execute in CI on Ubuntu. A nightly CI run has completed with Chromium, Firefox and WebKit all passing, confirming cross-browser execution is green in CI. Times depend on the network and on the shared demo hosts.

## Security testing and findings

The two targets are public sites built for practice. The security suite reproduces known weaknesses and checks that the controls that do exist work. See [docs/findings.md](docs/findings.md) for the full register of 25 documented findings (9 on Sauce Demo, 16 on Restful Booker).

How to read the results:

- A positive security test asserts the secure behaviour and fails if it breaks. `PUT` without a token must return 403.
- A finding test reproduces a defect. Its title starts with `FINDING:` or states the defect, it asserts the observed insecure behaviour, and it attaches a `finding` annotation. Green means the vulnerability was reproduced, not that the system is secure. If the vendor fixes it, the test fails and the finding is retired.

A host allow-list (`src/config/security-allowlist.ts`) is enforced in every security spec and in the agent pipeline, so the suite refuses to run against anything that is not explicitly listed. All findings were reproduced against authorized public demo targets only.

Hand-written findings are complemented, not replaced, by three automated scanners: OWASP ZAP (DAST, headers/cookies/known-vuln checks), nuclei (template-based scan, non-intrusive tags only, SARIF uploaded to the repo's Security tab), and Schemathesis (property-based API fuzzing from [openapi/restful-booker.yaml](openapi/restful-booker.yaml), hand-written because Restful Booker publishes no spec of its own). All three run report-only — they never fail CI, because these are intentionally imperfect public demo targets and their alerts are raw scanner output for triage, not pre-verified claims, which is why they are not auto-promoted into the curated findings register. In practice they already reproduce the register's own findings (ZAP and nuclei both flag the same missing CSP/HSTS/X-Powered-By headers as F-UI-07/F-API-16; Schemathesis independently rediscovers the same 500-on-bad-input and null-field-on-malformed-input behaviour as F-API-02 through F-API-08) plus additional raw signal a human would still need to triage before writing it up as a new finding.

OSV-Scanner adds a fourth, different kind of scan: not of the two live targets, but of this repo's own `package-lock.json`, for known-vulnerable dependencies (SARIF uploaded alongside nuclei's). It is report-only (`fail-on-vuln: false`) and complements Dependabot, which handles the actual version bumps (see [CI](#ci)).

The repository itself also has GitHub's native security features turned on: secret scanning with push protection (blocks a commit containing a credential before it lands), CodeQL default setup (SAST on this framework's own TypeScript/JavaScript source and its Actions workflows — live-verified clean, 0 findings on both), and Dependabot security updates (immediate PRs for security advisories, on top of the weekly version-update schedule). All of this surfaces in the repo's [Security tab](https://github.com/sevahil/qa-automation-framework/security).

## Mutation testing, performance budget and supply-chain scan

Three more nightly, report-only checks, each covering a gap the layers above don't:

- **Mutation testing (StrykerJS)** on `agent/gate.ts`, the one module with fast, dedicated, browser-free unit tests (`tests/agent/gate.spec.ts`, run in the `api` project). Measured in CI: **64.30% mutation score** (83 killed, 216 timeout, 166 survived, 47 errors, out of 512 mutants) — up from an earlier 33.12%-33.33% baseline after `tests/agent/gate.spec.ts` grew from 9 to 33 cases to cover branches (fixed-wait and brittle-locator variants, test.only/skip/fixme, the `.then()` polling hack, comment/quote parsing in `stripComments`/`readBalanced`) that previously had no test at all. Most of the still-surviving mutants are `ArrayDeclaration` mutations on the `WEB_FIRST_MATCHERS`/`STRONG_MATCHERS` Set literals — one per matcher name, with no realistic bug behind any single one — not chased further. (The same local-vs-CI gap documented before persists: a local run on this exact commit measured 71.83%; CI's number is the one that counts, since that's what actually runs in the pipeline.) `thresholds.break` is `null`, so this never fails CI; it's there to be watched over time. `src/utils/money.ts` and `src/api/booking.client.ts` are covered only by slower end-to-end specs (full-browser checkout, API CRUD), which would make the command-runner's per-mutant full-suite reruns impractically slow, so they're deliberately out of scope for now.
- **Lighthouse CI** against the public login page only (`https://www.saucedemo.com/`) — a real budget, not just raw scores: `lighthouserc.json` asserts minimum category scores (performance 0.80, accessibility 0.95, best-practices 0.70, SEO 0.55 — set just below the measured baseline of 0.88 / 1.00 / 0.77 / 0.63) and caps resource weight and request counts via LHCI's `resource-summary:*` assertions (script 220 KB, total 320 KB against a measured 177 KB / 243 KB). (LHCI's own `budgetPath` input can't be combined with `configPath` assertions — `Error: Cannot use both budgets AND assertions` — so everything lives in the one file.) The inventory page needs a login the action can't perform, so it isn't covered.
- **OSV-Scanner** on this repo's own `package-lock.json` (not the live targets) — see [Security testing and findings](#security-testing-and-findings).

## CI

| Workflow                    | Trigger                                    | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pr.yml`                    | push and pull request to `main`            | Install, lint, typecheck, `@smoke` on Chromium and API, CTRF PR-comment summary, report/JUnit artifacts, and a ZAP baseline (passive) scan of both targets in a parallel job.                                                                                                                                                                                                                                                                                   |
| `nightly.yml`               | daily at 02:17 UTC, or manual              | Matrix of Chromium, Firefox and WebKit, two shards each, plus the API project on Chromium. Blob/Allure/CTRF outputs are merged, the Playwright HTML report and the Allure report are published to GitHub Pages, and a CTRF job summary is posted. Six more parallel jobs: a ZAP full (active) scan, a nuclei template scan, a k6 smoke load test, a bounded Schemathesis fuzz run, Stryker mutation testing, Lighthouse CI, and an OSV-Scanner dependency scan. |
| `manual.yml`                | `workflow_dispatch`                        | Run a chosen tag (`@smoke`, `@regression`, `@security`, `@a11y`, `@visual`) in a chosen environment.                                                                                                                                                                                                                                                                                                                                                            |
| `dependabot-auto-merge.yml` | after `pr.yml` finishes on a Dependabot PR | Squash-merges GitHub Actions version bumps (that PR's own CI pass is the evidence) and npm bumps whose major version is unchanged; an npm major bump stays manual.                                                                                                                                                                                                                                                                                              |

CI uses `retries: 2`, `forbidOnly`, traces and video on first retry, and uploads reports even when tests fail. Dependabot watches both the npm and github-actions ecosystems weekly.

Live nightly report: [https://sevahil.github.io/qa-automation-framework/](https://sevahil.github.io/qa-automation-framework/) (Playwright HTML) and [the same host's `/allure/` path](https://sevahil.github.io/qa-automation-framework/allure/) (Allure). GitHub Pages is enabled with source set to GitHub Actions, and nightly publishing is green.

## Agent layer

`npm run auto -- --url <target> --goal "<goal>"` runs validate, explore and plan, generate, run, heal, gate, report. The gate (`agent/gate.ts`) rejects drafts with fixed waits, brittle locators, missing web-first assertions, or no assertion on real behaviour, and a draft is kept only if it is also green three times in a row. Everything lands in a gitignored `agent/generated/` folder and is never auto-committed. It is a governed workflow scaffold, not an autonomous merge bot: a human must review assertions before a draft moves into `tests/`. Details in [agent/README-agents.md](agent/README-agents.md).

`npm run explore -- --url <target> --time 10 --model qwen2.5:14b` is a second, local-only tool with its own small orchestrator (`agent/explore.ts`) — Playwright driving a real browser, paired with a local LLM (Ollama, any instruction-following model) making two kinds of judgment call each step: what unusual input or out-of-order action to try next, and whether the result looks wrong afterwards. The model never touches a selector directly — each step it's shown the page's real interactive elements by index and picks one, which keeps it grounded instead of inventing CSS that doesn't exist. A candidate finding is replayed twice more from a fresh page load before being reported, so a one-off misjudgment doesn't get reported as a finding. Not part of this repo's test suite and never runs in CI, since it needs a local model server a GitHub-hosted runner doesn't have. It explores the live app looking for real bugs, which is a different (slower, non-deterministic) approach from the rule-based gate above — and unlike the gate, nothing it finds is trusted without a human reading the reason.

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
- GitHub Pages is enabled (source: GitHub Actions); the nightly deploy step publishes the merged Playwright report and the Allure report there.
- ZAP, nuclei, k6, Schemathesis, Stryker, Lighthouse CI and OSV-Scanner all run report-only: a CI green does not mean they found nothing, only that nothing there is treated as a build-breaking regression. Their artifacts are for human triage, same as a finding candidate would be before it earns an entry in the findings register.
- Stryker's 64.30% mutation score (CI-measured, up from an earlier 33.12%-33.33% baseline) is a real number, not cherry-picked: the gate's tests pass and prove the happy path and most of its edge cases, but still don't catch every mutated behaviour. It's measured and watched, not chased to 100% - most of the remaining gap is low-value Set-literal mutants, not real missing coverage.
- Lighthouse CI only covers the public login page; the inventory page needs auth the action can't provide.
- `npm run explore` needs a local Ollama server; it does not run in CI and is not a substitute for the deterministic `tests/` suite. Both its "what to try next" and "does this look wrong" calls are LLM judgments — reproduced 3/3 before being reported, but still candidates for a human to read, not verified claims.
- 4 known, accepted `npm audit`/Dependabot moderate findings (minimatch, qs) are nested entirely inside `@stryker-mutator/core`'s own transitive dependency tree, dev-only, never touching production code or untrusted external input in how this repo uses Stryker. No non-breaking fix exists yet — `npm audit fix` reports a fix as "available" but can't actually apply one (`typed-rest-client`, which Stryker depends on, pins `qs` to a range with no patched version in it), and `npm audit fix --force` would downgrade `@stryker-mutator/core` to 6.4.1, undoing the Node 22+ upgrade. Left open to clear on its own once Stryker bumps its own dependencies upstream; tracked via the now-enabled Dependabot security updates.
- The Restful Booker OpenAPI spec (`openapi/restful-booker.yaml`) is hand-written and reverse-engineered from observed behaviour, since the API publishes no spec of its own; Schemathesis's `response_schema_conformance` check is only as strong as that hand-written spec.
- Sauce Demo and Restful Booker credentials are the ones the sites publish themselves and are kept in typed config. A real target would take its credentials from the environment (see the new application guide).
- The `ENV` variable (`local` or `ci`) is validated and exported but does not currently switch any targets.

## For a CV or LinkedIn (real numbers only)

> Designed and built a layered Playwright and TypeScript (strict) test automation framework covering UI, API, security, accessibility, visual, performance, fuzz, mutation and supply-chain testing: 110 distinct automated tests, 158 test executions across Chromium, Firefox, WebKit, Pixel 5 emulation and an API project. Full Chromium and API run: 108 passed, 2 intentionally skipped, 0 failed in about 11 seconds locally; stable across `--repeat-each=3` (322 passed, 0 failed). Documented 25 reproducible defects and weaknesses on two authorized public demo targets with a findings register that separates reproduced vulnerabilities from verified controls, backed by two DAST layers (OWASP ZAP and nuclei), property-based API fuzzing (Schemathesis against a hand-written OpenAPI spec), a k6 load smoke test, StrykerJS mutation testing of the agent's acceptance gate, a Lighthouse CI performance budget and an OSV-Scanner supply-chain dependency scan. Implemented a host allow-list guard, storageState-based authentication, zod-validated configuration and API schemas, a governed agent pipeline with an acceptance gate, Allure and CTRF reporting, and GitHub Actions CI (Dependabot-maintained, with a self-merging automation for safe dependency bumps) with a PR smoke+DAST job and a sharded three-browser nightly that publishes merged Playwright and Allure reports to GitHub Pages.

## License

MIT. See [LICENSE](LICENSE).
