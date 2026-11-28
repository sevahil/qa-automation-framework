# QA Automation Framework — Build Plan (Phase 1 / Opus)

Operational plan the Phase-2 Sonnet workers follow verbatim. If reality contradicts the plan, stop and return to planning.

## 0. Hard constraints (from user vault rules + prompt)

- No AI/model attribution anywhere (code, README, commits, PR). Exception: third-party license/attribution text (base project section).
- No explanatory comments / TODO / NOTE / banner blocks inside project code. Explanations go to docs/ and the Obsidian note only.
- Every project ships install (`kur.sh`) + fail-closed dependency check.
- Strict TypeScript, ESLint (+ playwright plugin), Prettier from day one.
- Tests: independent, parallel-safe, deterministic. No fixed waits. Role/test-id locators. Web-first assertions. Isolated data created+removed per test. Login once via storageState.
- Targets only: saucedemo.com (UI), restful-booker.herokuapp.com (API). Security allow-list enforced in config; tests refuse hosts off the list.
- Repo private; user flips to public. GitHub Pages only with user go-ahead.
- Small meaningful commits. noreply git identity.

## 1. Base selection (research result)

Chosen base: **marcoveraz/playwright-typescript-framework** — MIT, Copyright (c) 2026 marcoveraz. Keep LICENSE, credit in README.

Taken from base (kept/adapted): layered `src/config` env pattern, custom fixtures pattern (base→pages→auth), Sauce Demo page objects (Login, Inventory, HeaderMenu, ShoppingCart, Checkout{Information,Overview,Complete}), models, `Utils.getUniqueRandomNumbers`/`extractNumber`, visual-snapshot idea, GH Actions skeleton.

Patched in base (record each in README "patched" list):
- `prod: stageConfig` → correct prod config (bug).
- playwright.config: `retries:1` always → CI-only; removed `slowMo:800`; removed `viewport:null`+`--start-maximized` (non-deterministic) → fixed viewport; single jsonplaceholder baseURL → per-project baseURL from config; added projects (setup/chromium/firefox/webkit/api/mobile), fullyParallel, forbidOnly, tags, video on retry only.
- Removed `console.log` from page objects.
- API layer retargeted jsonplaceholder → Restful Booker with typed models.
- Hardcoded creds in config → env + `.env.example`; added startup validation (fail-fast).
- Added storageState auth.setup.ts (base logged in every test via UI).

Added by us (not in base): env validation module, security suite, business-logic/abuse suite, a11y suite (axe), security allow-list guard, agent layer + acceptance gate, docs (strategy/architecture/new-app guide/flaky-policy), 3 CI workflows, Pages publish, CV section.

Rejected alternatives: akshayp7 (demoqa-focused, SonarQube/Docker heavy, not Sauce Demo), vasu31dev (no LICENSE file — can't reuse), abhaybharti (no license).

## 2. Target recon (measured live 2026-11-28 — drives test oracles)

### Sauce Demo
- Users (site-published): standard_user, locked_out_user, problem_user, performance_glitch_user, error_user, visual_user / secret_sauce.
- Products (name → price): Backpack 29.99, Bike Light 9.99, Bolt T-Shirt 15.99, Fleece Jacket 49.99, Onesie 7.99, Test.allTheThings() T-Shirt (Red) 15.99.
- Sort: "Name (A to Z)", "Name (Z to A)", "Price (low to high)", "Price (high to low)".
- Tax rate: 8% of item subtotal, rounded to cent (backpack 29.99 → tax 2.40 → total 32.39). Oracle: tax = round(subtotal*0.08,2); total = subtotal+tax.
- Auth: cookie `session-username` (value = username), httpOnly=false, secure=false, sameSite=Lax. Cart: localStorage `cart-contents` = JSON array of item indices.
- Protected redirect: GET /inventory.html logged-out → "/" + error "Epic sadface: You can only access '/inventory.html' when you are logged in."
- Locators: data-test attributes everywhere (`[data-test="..."]`), roles work (button "Add to cart"/"Open Menu", combobox sort).
- **Findings (to encode as security/abuse tests):**
  - F-UI-1 business logic: direct nav to /checkout-complete.html shows order confirmation with no cart/payment step (no server-side flow enforcement). Also /checkout-step-two.html directly reachable.
  - F-UI-2 headers: no CSP / HSTS / X-Frame-Options / X-Content-Type-Options (GitHub Pages static host).
  - F-UI-3 cookie: auth cookie lacks httpOnly + secure; client-side forgeable auth.
  - F-UI-4 known-defect users: problem_user (broken images / sort / field bugs), performance_glitch_user (slow), error_user/visual_user. Tests document defects without flaking.

### Restful Booker
- Base: https://restful-booker.herokuapp.com ; /ping → 201.
- Auth: POST /auth {username:"admin",password:"password123"} → {token}. Token used as `Cookie: token=<t>` for PUT/PATCH/DELETE.
- CRUD: POST /booking → 200 {bookingid, booking}. GET /booking/:id → 200. GET /booking → list of {bookingid}. PUT (full) + PATCH (partial) need token. DELETE → 201; repeat DELETE → 405; GET after → 404.
- Content negotiation: Accept: application/json vs application/xml both served.
- **Findings (to encode as API/security tests, asserted as real behavior):**
  - F-API-1 bad creds → HTTP 200 + `{"reason":"Bad credentials"}` (not 401).
  - F-API-2 missing field / empty body / wrong-type (firstname:number) → 500 Internal Server Error (not 400).
  - F-API-3 totalprice as string "abc" → 200, stored as null (silent coercion).
  - F-API-4 invalid date → 200, stored "0NaN-aN-aN".
  - F-API-5 checkout before checkin → accepted (no range validation).
  - F-API-6 negative totalprice → accepted (POST and PATCH).
  - F-API-7 NoSQL operator injection: `?firstname[$ne]=x` / `[$regex]` returns all bookings (auth filter bypass on query params).
  - F-API-8 stored XSS/SQLi payloads persisted verbatim (no input sanitization server-side; document, not exploitable on this API).
  - F-API-9 no auth lockout / rate limit on /auth.
  - F-API-10 PUT/PATCH/DELETE without token → 403 (this is correct behavior → positive auth test).
  - F-API-11 info disclosure header `x-powered-by: Express`.

## 3. Final structure

```
src/
  config/
    env.ts                 # loads dotenv, picks app+environment, validates, freezes, exports typed config
    types.ts               # AppConfig, EnvName, SecurityConfig types
    apps/
      saucedemo.ts         # per-env (local/ci) baseURL, users map, timeouts
      restful-booker.ts    # baseURL, auth creds (demo-published), timeouts
    security-allowlist.ts  # allowed hosts; assertAllowedHost(url) throws if off-list
  pages/
    saucedemo/ LoginPage, InventoryPage, CartPage, CheckoutInfoPage, CheckoutOverviewPage, CheckoutCompletePage
  components/
    saucedemo/ HeaderMenu  # burger menu + cart badge (reusable)
  api/
    http-client.ts         # thin typed wrapper over APIRequestContext
    booking.client.ts      # auth(), create/get/getIds/update/patch/delete
    models/ booking.ts, auth.ts   # request/response types + zod schemas
  fixtures/
    base.fixtures.ts       # page objects + components injection
    api.fixtures.ts        # bookingClient + authToken
    index.ts               # merged test/expect
  data/
    booking.factory.ts     # unique booking per test + cleanup registry
    users.ts               # Sauce Demo user table (data-driven login)
  utils/
    money.ts               # parsePrice, sumPrices, tax, total
    assertions.ts          # schema-validate helper (zod)
tests/
  auth.setup.ts            # logs into Sauce Demo once → .auth/saucedemo.json storageState
  ui/ login.spec, inventory-sort.spec, cart.spec, checkout.spec, logout.spec, problem-user.spec
  api/ auth.spec, booking-crud.spec, booking-negative.spec, booking-schema.spec
  security/ ui-auth.spec, api-authz.spec, injection.spec, headers-cookies.spec, business-logic.spec, abuse.spec
  accessibility/ a11y.spec
  visual/ inventory.visual.spec
  ui-api/ prepared-data.spec   # create via API path where applicable (Sauce Demo has no public API → documented; combined test = seed cart state then verify UI)
agent/
  auto.ts                  # orchestrator: plan→generate→run→heal→gate→report
  gate.ts                  # acceptance gate: locator/assertion rules + 3x green + real-behavior check
  README-agents.md
docs/
  test-strategy.md, architecture.md, new-application-guide.md, flaky-policy.md
.github/workflows/
  pr.yml       # push/PR: install, lint, typecheck, smoke (chromium+api)
  nightly.yml  # full regression chromium+firefox+webkit, sharded, merged report, Pages publish
  manual.yml   # workflow_dispatch: inputs tag + environment
playwright.config.ts, tsconfig.json, eslint.config.js, .prettierrc, .env.example,
.gitignore, LICENSE (base MIT + our NOTICE), README.md, kur.sh, package.json
```

## 4. playwright.config.ts

- `fullyParallel: true`, `forbidOnly: !!CI`, `retries: CI?2:0`, `workers` default.
- reporter: `[['html',{open:'never'}], ['junit',{outputFile:'results/junit.xml'}], ['list']]`.
- `use`: trace `on-first-retry`, screenshot `only-on-failure`, video `on-first-retry`.
- projects: `setup` (auth.setup.ts) → chromium/firefox/webkit (deps: setup, storageState for UI) ; `api` (no browser, testDir tests/api + security api specs) ; `mobile` (Pixel 5). Security UI specs run under chromium; a11y under chromium; visual under chromium.
- baseURL per project from config (saucedemo for browser projects; booking client builds its own base).
- Tags via grep: @smoke @regression @security @a11y @visual on test titles.

## 5. Phase-2 tickets (each → Sonnet subagent, I review+verify)

- T01 tooling: package.json deps+scripts, tsconfig strict, eslint flat + playwright plugin, prettier, .gitignore, .env.example, kur.sh, LICENSE/NOTICE. Verify: npm i, lint, typecheck clean on empty.
- T02 config+allowlist+env validation. Verify: typecheck; bad env → throws.
- T03 Sauce Demo pages+components+fixtures+auth.setup storageState. Verify: typecheck.
- T04 UI tests (login data-driven, sort, cart, checkout math, logout, problem-user). Verify: run chromium green.
- T05 Restful Booker client+models+zod+factory+api fixtures. Verify: typecheck.
- T06 API tests (auth, CRUD, negative, schema). Verify: run api project green.
- T07 security+abuse+business-logic tests (+allow-list guard). Verify: run @security green; findings reported as named results.
- T08 a11y (axe, fail on serious/critical) + visual (masked). Verify: run @a11y, @visual green.
- T09 agent layer (init-agents wrap + gate + report script `npm run auto`). Verify: gate unit-checks; dry doc.
- T10 CI (3 workflows) + Pages. Verify: `act`/yaml lint or actionlint; schema valid.
- T11 docs (strategy/arch/new-app/flaky) + README (hiring-manager, Mermaid, badges, CV section with real numbers) + stability `--repeat-each=3`.

## 5b. Review refinements (self-review; Codex unavailable — ChatGPT account rejects configured models gpt-6.1-sol/gpt-6-astra. Proceeding under user's explicit standing autonomy order; targets public, no sensitive data, no irreversible action. Local Sonnet code-reviewer agent substitutes as correctness check per ticket.)

- storageState scope: auth.setup logs in standard_user → `.auth/saucedemo.json`. UI browser projects use it. Specs needing logged-out state (login.spec, logout redirect, security ui-auth, problem/locked-out user) override with `test.use({ storageState: undefined })` and log in fresh. Encode explicitly.
- API project: no browser, no storageState, no browser baseURL; uses Playwright `request` fixture only; `testDir`/`testMatch` = tests/api + api-security specs. fullyParallel true.
- Booker token: **worker-scoped** `authToken` fixture (one /auth per worker, not per test). No rate limit measured, but cleaner.
- Booker shared global state: injection/list tests MUST assert **relative/behavioral** facts, never absolute counts (other workers + public users mutate data). `$ne` test: assert it returns strictly more rows than an exact-match filter for a unique just-created value, and that a known-created id is present. Never `toБe(1660)`.
- Factory cleanup: afterEach deletes every id in a per-test registry regardless of assertion outcome (try/finally), so a failed assertion never leaks a booking.
- Security/abuse honesty model (resolves "no false pass"): two kinds. (a) **Positive security tests** assert expected-secure behavior and fail if broken (PUT w/o token → 403). (b) **Finding tests** reproduce a confirmed defect: test TITLE states the defect, body asserts the observed insecure behavior deterministically, and attaches `test.info().annotations.push({type:'finding', description})`. Green here = "vulnerability reproduced/present", NOT "secure". Documented loudly in docs/test-strategy.md + a generated FINDINGS section; a custom reporter line prints findings. No defect is masked as a silent pass.
- Agent layer honesty: `npx playwright init-agents` scaffolds planner/generator/healer; gate = static lint (reject `waitForTimeout`, raw CSS `page.locator` where role/test-id exists, missing web-first assertion) + runtime `--repeat-each=3`. "Asserts real behavior" needs human review → keep human gate; README states agent layer is a governed workflow scaffold, not an autonomous merge bot. Rejected/generated drafts go to `agent/generated/` (gitignored), never auto-committed. Degrade gracefully if AI CLI absent.
- Sauce Demo has **no public API** → true API→UI cross-app prep not possible. Combined test = programmatic state seeding (inject auth cookie + `cart-contents` localStorage via browser context) then verify UI reflects it. Document the limitation honestly; do not pretend Booker data shows in a Sauce UI.
- Visual snapshots are OS-specific. Commit linux baselines; visual project pinned chromium; CI linux only; `test:visual:update` script regenerates. Document baselines are platform-bound; mask any dynamic region.
- tsconfig: strict + noUncheckedIndexedAccess + noImplicitOverride. ESLint flat config (typescript-eslint + eslint-plugin-playwright). `.nvmrc` = 20.
- CI Pages: nightly publishes merged HTML report; `permissions: {pages: write, id-token: write}`; sharded matrix across 3 browsers + `merge-reports`.
- Booker/Sauce creds are site-published demo creds → allowed in config per prompt. `.env.example` carries base URLs + optional overrides, not secrets.

## 6. Gates before "done"

Clean clone installs+runs per README; `npm run verify` passes; full suite `--repeat-each=3` passes; 3 workflows valid+green; no secrets/.env/node_modules in git; .gitignore+LICENSE+tidy history. Report with real counts.
