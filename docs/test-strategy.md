# Test strategy

This framework tests two public demo applications that exist for practice and security training:

- Sauce Demo (`https://www.saucedemo.com`): a static web shop with login, inventory, cart and a three-step checkout.
- Restful Booker (`https://restful-booker.herokuapp.com`): a booking REST API with token authentication and full CRUD.

Both are shared, publicly mutable systems that the project does not control. The strategy is written around that fact.

## Risks per application

### Sauce Demo (UI)

| Area         | Risk if it breaks                                                                              | What we check                                                                                                 |
| ------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Auth         | Valid users cannot get in, locked or invalid users get in, protected pages open without login. | Data-driven login for valid, locked-out, wrong-password, empty-field cases; logout; protected-page redirect.  |
| Cart         | Wrong badge count, items lost on reload, remove does not remove.                               | Add and remove, badge tracking, cart contents persisting across reload.                                       |
| Checkout     | Wrong totals or tax, form accepting incomplete data, order completing in a broken state.       | Subtotal, 8 percent tax and total computed from the catalogue; per-field validation order; completion screen. |
| Catalogue    | Sorting returns the wrong order.                                                               | All four sort options against the configured product list.                                                    |
| Defect users | `problem_user` shows broken behaviour that regressions could hide.                             | Documented as findings, not ignored (see the honesty convention below).                                       |

### Restful Booker (API)

| Area       | Risk if it breaks                                                        | What we check                                                                                                                                              |
| ---------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CRUD       | Bookings cannot be created, read, updated, patched or deleted correctly. | Full lifecycle with isolated data per test, deletion verified by a follow-up 404.                                                                          |
| Auth       | Mutations possible without a token, or a token that does not work.       | Token issuance; PUT, PATCH and DELETE rejected with 403 without or with an invalid token.                                                                  |
| Validation | Bad input accepted or crashing the server.                               | Missing, empty, wrongly typed, out-of-range and malformed payloads. The API often answers 500 or 200 where 4xx is correct; these are recorded as findings. |
| Contract   | Response shape drifts and consumers break silently.                      | Responses validated against zod schemas for single booking, creation response and id list.                                                                 |

## What is automated first, and why

Order of automation follows value and stability, not ease:

1. Login, cart and checkout on Sauce Demo and CRUD plus token auth on Restful Booker. These are the revenue and access paths, their behaviour is deterministic, and their locators (`data-test` attributes, roles) and endpoints do not change.
2. Negative behaviour and security checks on the API. They run in milliseconds without a browser and expose the most defects per second of runtime.
3. A small accessibility scan (axe-core, WCAG 2 A and AA tags) on five page states and three masked visual snapshots. These are cheap to keep and catch regressions the functional tests cannot see.

Smoke tests (`@smoke`, 13 tests) cover the highest-value path of each layer and run on every push and pull request. `@regression` adds the long tail and runs nightly.

## What stays manual

- Judging whether a finding is exploitable in a real deployment. These targets are demo apps; the suite proves a behaviour, not business impact.
- Full accessibility evaluation. Automated engines find only part of the WCAG problems. Keyboard flow, focus order, screen reader output, cognitive load and colour-contrast edge cases need a person.
- Visual judgement beyond pixel diffs, exploratory testing, usability.
- Anything involving real payment, real user data or a real production system. None of that is in scope here.
- Cross-device behaviour beyond the configured Pixel 5 emulation.

## How the layers keep browser tests few and valuable

Browser tests are slow and the most flaky layer, so each layer is pushed down as far as it can go:

- Business rules that can be checked over HTTP (validation, authorization, schema, header policy, injection) are API or request-level tests with no browser.
- Pure logic (tax and total arithmetic, the host allow-list, the agent gate rules) is tested without any page.
- Browser tests exist only where the browser is the thing under test: login, cart, checkout, rendering, accessibility, visual.
- Authentication is done once in a setup project and reused through `storageState`, so UI tests do not repeat the login flow. Specs that need a logged-out state opt out explicitly.
- API test data is created per test with unique values and removed in a `finally` path, so tests are independent, parallel-safe and never leak bookings on failure.
- Because Restful Booker is shared and public, tests never assert absolute counts of shared data; they assert relative and behavioural facts about records they created.

Result: 16 UI tests (executed on four browser configurations) against 25 API, 27 security, 33 agent-gate unit tests, 5 accessibility and 3 visual tests.

## Findings honesty convention

The security and negative-behaviour suites contain two different kinds of test, and a green result means different things.

1. Positive security tests assert the secure behaviour and fail if it breaks. Example: `PUT` without a token must return 403. A green result means the control works. If someone removes the control, the test goes red.
2. Finding tests reproduce a confirmed defect. The title starts with `FINDING:` (or states the defect), the body asserts the observed insecure behaviour deterministically, and the test attaches an annotation of type `finding` with the description. A green finding test means the vulnerability was reproduced. It does not mean the system is secure.

Rules that follow from this:

- No defect is masked as a silent pass. Every finding carries the annotation and is listed in [findings.md](findings.md).
- If a vendor fixes a defect, its finding test fails. That is intentional: the failure is the signal to remove the finding and, where useful, add a positive test for the fixed behaviour.
- Tests that are not applicable (a coupon feature and a per-user cart do not exist on Sauce Demo) are skipped with an explicit reason, not faked.
- All findings were reproduced against authorized public demo targets only. The suite is not a tool for testing systems you are not permitted to test; see the allow-list in [architecture.md](architecture.md).

## Reporting

Every run writes an HTML report, JUnit XML (`results/junit.xml`), and on failure screenshots, plus trace and video on the first retry in CI. The nightly workflow merges sharded blob reports into one HTML report.
