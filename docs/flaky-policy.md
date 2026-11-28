# Flaky test policy

A flaky test is one that passes and fails on the same code and the same environment. Flakiness is a defect to be diagnosed, not noise to be retried away. This policy applies to every layer.

## Principles

- Retries are a diagnostic aid in CI (`retries: 2`, local `0`), never a fix. A test that needed a retry to pass is recorded as flaky in the report and counts against this policy.
- No test is silently retried, silently skipped or silently loosened to go green. Every exception is visible in the repository with an owner and a deadline.
- Fixed waits (`waitForTimeout`, sleeps) are not an acceptable remedy. The agent gate rejects them in generated drafts; reviewers reject them in hand-written code.
- Global state is not shared. Tests create their own data, clean it up in a `finally` path, and never assert absolute counts of shared records.

## How flakiness is measured

1. Stability pass before merge: run the changed tests repeatedly.

   ```bash
   npx playwright test --project=setup --project=chromium --project=api --repeat-each=3
   ```

   Every repeat must pass. For a suspect test, raise the count and isolate it:

   ```bash
   npx playwright test tests/ui/cart.spec.ts --project=chromium --repeat-each=20 --workers=4
   ```

   Run it with parallel workers as well as `--workers=1`; a test that fails only in parallel shares state.

2. Nightly signal: the nightly run executes with CI retries. The HTML report marks a test that failed first and passed on retry as flaky, and the trace, screenshot and video of the failed attempt are attached. A flaky mark in the nightly report opens an entry in the quarantine list below within one working day.

3. Agent-generated drafts: the acceptance gate requires three consecutive green repeats before a draft is even offered for review.

Results are recorded as counts of passed, failed and flaky tests per run. A stability claim always quotes the actual repeat count and the actual numbers.

## How a failure is classified

Open the trace of the failed attempt first, then decide.

| Class       | Typical evidence                                                                                             | Typical fix                                                                                                        |
| ----------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Test        | Race against an animation or async update, shared data, order dependence, brittle locator, wrong assertion.  | Use a web-first assertion, a role or test-id locator, isolate data, remove the order dependency.                   |
| Environment | Network error, DNS or TLS failure, slow cold start of the public demo host, CI runner resource limits.       | Raise the specific timeout in config with a reason, fail with a clear message, or run the check at a calmer layer. |
| Product     | The application is genuinely inconsistent: intermittent 5xx, non-deterministic data, a real race in the app. | Report it as a product defect. Keep the test, assert the stable part, document the instability as a finding.       |

The target applications are shared public demos, so environment-class failures (host slow or briefly down) are expected. They are handled by honest timeouts and clear error messages, not by blind retries and not by hiding the failure.

## Quarantine

If a flaky test cannot be fixed within the same change:

1. Move it out of the blocking set by replacing its `@smoke` or `@regression` tag with `@quarantine` in its title, so the PR smoke and nightly greps no longer select it. Do not delete it and do not comment it out.
2. Add an entry to the table below in the same commit.
3. Quarantined tests still run in a non-blocking job or on demand (`--grep @quarantine`) so their state stays visible.

| Test | Class | Owner | Quarantined on | Fix deadline | Status                        |
| ---- | ----- | ----- | -------------- | ------------ | ----------------------------- |
| none | -     | -     | -              | -            | The quarantine list is empty. |

Rules for the list:

- Every entry has a named owner and a deadline no more than 14 days after the quarantine date.
- An entry that passes its deadline is escalated: either it is fixed now, or the test is deleted with a written reason, or the deadline is renewed once with a stated cause. Silent expiry is not allowed.
- The list is reviewed in the weekly triage. A growing list is a quality signal and is reported, not hidden.

## Fix, then release

1. Reproduce with `--repeat-each` and the failing trace.
2. Fix the root cause in the test, the environment config or the product report.
3. Prove it: `--repeat-each=20` green, and a green nightly run.
4. Remove the `@quarantine` tag and the table entry in the same commit as the fix.

## What is never allowed

- Increasing retries to make a test pass.
- Adding `waitForTimeout` or arbitrary sleeps.
- Wrapping assertions in try/catch to swallow failures.
- Marking a test `test.skip` or `test.fixme` without a reason string and a quarantine entry.
- Deleting a failing test without a written explanation in the commit.
