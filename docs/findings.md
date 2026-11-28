# Findings register

This is the consolidated list of every defect and weakness documented by the suite. Each row corresponds to a test that attaches an annotation of type `finding` (the `FINDING:` tests in `tests/security`, the negative-behaviour tests in `tests/api/booking-negative.spec.ts` and `tests/api/auth.spec.ts`, and `tests/ui/problem-user.spec.ts`). The finding text is the annotation description from the test.

Scope and honesty:

- All findings were reproduced against authorized public demo targets only: Sauce Demo (`www.saucedemo.com`) and Restful Booker (`restful-booker.herokuapp.com`). Both are intentionally imperfect practice applications. Nothing here describes a production system.
- A green finding test means the vulnerability or defect was reproduced. It does not mean the system is secure. If a vendor fixes the behaviour, the finding test fails, which is the signal to retire the finding.
- Positive security tests, which assert secure behaviour and fail when it breaks, are not findings and are listed separately at the end.
- Severity is deliberately not scored. These are demo targets and a score would imply a real-world impact that was not assessed.

24 tests carry findings: 8 on Sauce Demo and 16 on Restful Booker. One test (`headers-cookies`) records several related header findings under a single id.

## Sauce Demo

| ID      | App        | Finding                                                                                                                                                 | Test file                                |
| ------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| F-UI-01 | Sauce Demo | Authentication is a client-set cookie `session-username` holding the bare username; forging it grants access with no password or server-issued token.   | `tests/security/ui-auth.spec.ts`         |
| F-UI-02 | Sauce Demo | The `session-username` cookie is set without HttpOnly and Secure: readable by page scripts and sendable over plain HTTP.                                | `tests/security/ui-auth.spec.ts`         |
| F-UI-03 | Sauce Demo | `GET /checkout-complete.html` renders the order confirmation with an empty cart and no checkout flow: no server-side enforcement of step order.         | `tests/security/business-logic.spec.ts`  |
| F-UI-04 | Sauce Demo | `GET /checkout-step-two.html` renders totals and the Finish button without the information step being completed.                                        | `tests/security/business-logic.spec.ts`  |
| F-UI-05 | Sauce Demo | Cart state lives in localStorage `cart-contents` and is trusted as-is: the same item can be injected twice, which the Add to cart control never allows. | `tests/security/abuse.spec.ts`           |
| F-UI-06 | Sauce Demo | Cart indices are not validated against the catalogue: an out-of-range value yields a cart badge of 1 and an empty cart.                                 | `tests/security/abuse.spec.ts`           |
| F-UI-07 | Sauce Demo | Responses lack the Content-Security-Policy, Strict-Transport-Security, X-Frame-Options and X-Content-Type-Options headers.                              | `tests/security/headers-cookies.spec.ts` |
| F-UI-08 | Sauce Demo | `problem_user`: all inventory product images resolve to the same `sl-404` placeholder instead of per-product images.                                    | `tests/ui/problem-user.spec.ts`          |

## Restful Booker

| ID       | App            | Finding                                                                                                                                                                                                                                                                                    | Test file                                |
| -------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| F-API-01 | Restful Booker | `POST /auth` with bad credentials returns HTTP 200 and `{"reason":"Bad credentials"}` instead of 401.                                                                                                                                                                                      | `tests/api/auth.spec.ts`                 |
| F-API-02 | Restful Booker | `POST /booking` without `lastname` returns HTTP 500 instead of a 4xx validation error.                                                                                                                                                                                                     | `tests/api/booking-negative.spec.ts`     |
| F-API-03 | Restful Booker | `POST /booking` with an empty JSON object returns HTTP 500 instead of a 4xx error.                                                                                                                                                                                                         | `tests/api/booking-negative.spec.ts`     |
| F-API-04 | Restful Booker | `POST /booking` with numeric `firstname` returns HTTP 500 instead of a 4xx error.                                                                                                                                                                                                          | `tests/api/booking-negative.spec.ts`     |
| F-API-05 | Restful Booker | `POST /booking` with `totalprice` "abc" returns 200 and stores `totalprice` as null.                                                                                                                                                                                                       | `tests/api/booking-negative.spec.ts`     |
| F-API-06 | Restful Booker | `POST /booking` with an invalid checkin date returns 200 and stores "0NaN-aN-aN".                                                                                                                                                                                                          | `tests/api/booking-negative.spec.ts`     |
| F-API-07 | Restful Booker | `POST /booking` with checkout earlier than checkin returns 200 (no date range check).                                                                                                                                                                                                      | `tests/api/booking-negative.spec.ts`     |
| F-API-08 | Restful Booker | `POST /booking` with `totalprice` -500 returns 200 (no lower bound validation).                                                                                                                                                                                                            | `tests/api/booking-negative.spec.ts`     |
| F-API-09 | Restful Booker | The server trusts client-supplied pricing: a booking with `totalprice` -500 is accepted and persisted (price tampering). Same root cause as F-API-08, reproduced from the abuse angle.                                                                                                     | `tests/security/abuse.spec.ts`           |
| F-API-10 | Restful Booker | `firstname[$ne]=<value>` is not validated: the filter is silently dropped and the full booking listing is returned, including the record the `$ne` operator should have excluded. Operator syntax is not evaluated, so this is a filter bypass and not confirmed NoSQL operator injection. | `tests/security/injection.spec.ts`       |
| F-API-11 | Restful Booker | Input is persisted without validation or encoding; not exploitable on a JSON-only API, but any HTML consumer of this data would inherit stored XSS.                                                                                                                                        | `tests/security/injection.spec.ts`       |
| F-API-12 | Restful Booker | Booking records carry no owner: a single shared admin token modifies any booking id created by anyone (BOLA-style, single-role API).                                                                                                                                                       | `tests/security/api-authz.spec.ts`       |
| F-API-13 | Restful Booker | `PATCH /booking/:id` accepts static HTTP Basic credentials in addition to the token cookie, widening the authentication surface.                                                                                                                                                           | `tests/security/api-authz.spec.ts`       |
| F-API-14 | Restful Booker | Deleting an already-deleted booking returns 405 Method Not Allowed rather than 404, an inconsistent and misleading contract.                                                                                                                                                               | `tests/security/abuse.spec.ts`           |
| F-API-15 | Restful Booker | Repeated failed `/auth` attempts are all answered normally and the account still authenticates afterwards: no lockout, throttling or 429.                                                                                                                                                  | `tests/security/abuse.spec.ts`           |
| F-API-16 | Restful Booker | Responses expose `x-powered-by: Express`, disclosing the server framework, and lack the Content-Security-Policy, Strict-Transport-Security, X-Frame-Options and X-Content-Type-Options headers.                                                                                            | `tests/security/headers-cookies.spec.ts` |

## Positive security controls (not findings)

These assert the secure or correct behaviour and fail if it regresses.

| Control                                                                                              | App            | Test file                               |
| ---------------------------------------------------------------------------------------------------- | -------------- | --------------------------------------- |
| `PUT` without a token returns 403                                                                    | Restful Booker | `tests/security/api-authz.spec.ts`      |
| `PATCH` with an invalid token returns 403                                                            | Restful Booker | `tests/security/api-authz.spec.ts`      |
| `DELETE` without a token returns 403 and keeps the booking                                           | Restful Booker | `tests/security/api-authz.spec.ts`      |
| An SQL injection string in a query filter matches nothing                                            | Restful Booker | `tests/security/injection.spec.ts`      |
| Logged-out access to a protected page is redirected with an error                                    | Sauce Demo     | `tests/security/ui-auth.spec.ts`        |
| Checkout confirmation is not reachable when logged out                                               | Sauce Demo     | `tests/security/business-logic.spec.ts` |
| Allow-list accepts known hosts, refuses off-list hosts, refuses empty or malformed targets (3 tests) | Both           | `tests/security/allowlist.spec.ts`      |

Two abuse cases are skipped on purpose with a stated reason: coupon or discount code reuse and access to another user's cart, because Sauce Demo has neither a coupon feature nor a server-side, user-addressable cart.

## How to read a failure

- A finding test turns red: the target changed. Check whether the defect was fixed, then retire the finding or convert it into a positive test.
- A positive security test turns red: a control is broken. Treat it as a regression.
