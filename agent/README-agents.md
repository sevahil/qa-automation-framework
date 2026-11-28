# Agent layer

`npm run auto -- --url <target> --goal "<goal>"` runs a governed pipeline: validate, explore and plan, generate, run, heal, gate, report. It is a workflow scaffold with a hard acceptance gate. It is not an autonomous merge bot.

## Prerequisites

Automated generation needs both of these. If either is missing the pipeline prints a notice, generates nothing, and carries on over drafts already in `agent/generated/`. It never fabricates results.

1. Playwright Test Agents definitions: `npx playwright init-agents` (planner, generator, healer). The orchestrator looks for `playwright-test*` agent files in `.github/agents` or `.claude/agents`.
2. An AI CLI exported as `AGENT_AI_CLI`, for example `export AGENT_AI_CLI="claude -p"`. The orchestrator appends the prompt as the final argument, runs it without a shell, and gives it only the target URL and goal.

## Workflow

1. Validate: the target host must be on the security allow-list (`src/config/security-allowlist.ts`). Off-list targets are refused with a non-zero exit before anything is explored.
2. Explore, plan, generate: the AI CLI drives the planner and generator agents and writes `*.spec.ts` drafts to `agent/generated/`.
3. Gate: every draft goes through the static gate, then `playwright test --repeat-each=3` using `agent/playwright.drafts.config.ts`.
4. Heal: drafts that pass the static gate but are not 3/3 green get one healer pass, then are re-gated from scratch. Skipped when the tooling is absent.
5. Decide: a draft is kept only if the static gate passes and all repeats are green.
6. Report: `agent/report.md` (override with `--out`) lists url and goal, generated count, kept drafts, rejected drafts with reasons, and the real passed, failed and flaky counts.

## Static gate rules

Implemented in `agent/gate.ts` as pure functions (`evaluateDraft`, `evaluateSource`, `gateReport`). A draft is rejected with specific reasons if any rule fails:

- No fixed waits: `waitForTimeout`, `setTimeout(`, bare `sleep(`.
- No brittle locators: `locator('//...')`, `xpath=`, `locator('text=...')`, nth-based CSS (`:nth-child(`, `.nth(` on a raw locator, `nth=`).
- Web-first assertions: at least one `await expect(` with a non-literal subject; no `.then(` polling; no non-awaited web-first matcher such as `expect(locator).toHaveText(...)`.
- Real behavior: at least one assertion beyond visibility or state checks (`toHaveText`, `toContainText`, `toHaveURL`, `toHaveValue`, `toHaveCount`, `toBe`, `toEqual` and similar). `expect(await x.isVisible()).toBe(true)` counts as a visibility check. Assertions on literals are ignored.
- Structure: at least one `test(...)`, and no `test.only`, `test.skip` or `test.fixme`.
- Unreadable or empty files are rejected.

Fixed-wait and locator rules scan the raw text including comments, so a rejected token inside a comment still rejects. Assertion rules ignore comments.

## Trust model

- Generated tests are drafts. Nothing is auto-trusted, auto-merged or auto-committed.
- The gate proves hygiene and stability. It cannot prove that an assertion is meaningful for the business goal, so a human review step is mandatory before any kept draft is moved into `tests/`.
- `agent/generated/`, `agent/generated-results/` and `agent/report.md` are gitignored. Rejected drafts stay in quarantine and are never committed.
